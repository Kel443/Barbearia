/**
 * ============================================================
 *  BARBEARIA PREMIUM — Script Principal
 *  Lógica das páginas. Os dados ficam no Firebase (Firestore):
 *    config/site  → status, horários, preço, PIX, aviso e redes
 *    config/pix   → imagem do QR Code
 *    produtos     → um documento por produto
 *    ocupados     → um documento por horário (AAAA-MM-DD_HH:MM)
 * ============================================================
 */

// ── Chaves e valores padrão ──
const DEFAULTS = {
  barbearia_status:    'aberto',
  barbearia_atividade: 'livre',
  horario_manha_abre:  '08:00',
  horario_manha_fecha: '12:00',
  horario_tarde_abre:  '14:00',
  horario_tarde_fecha: '18:00',
  preco_corte:         '35.00',
  pix_chave:           '',
  aviso_texto:         '',
  aviso_ativo:         'false',
  whatsapp_numero:     '',
  instagram_link:      '',
  facebook_link:       ''
};

// ── Utilitários ──

// Cópia local do que está no Firestore, atualizada em tempo real
let site = {};
let siteCarregado = false;
let pixQrcode = '';
let produtos = [];
let horariosOcupados = null;   // Set de 'HH:MM' da data escolhida; null = carregando
let pararOcupados = null;

const refSite = () => db.collection('config').doc('site');
const refPix = () => db.collection('config').doc('pix');
const refOcupado = (data, hora) => db.collection('ocupados').doc(`${data}_${hora}`);

function getData(key) {
  return site[key] ?? DEFAULTS[key] ?? '';
}

function erroLeitura(erro) {
  console.error(erro);
  showToast('Não foi possível carregar os dados. Verifique a internet.', 'error');
}

/** Executa uma gravação; avisa e retorna false se ela falhar */
async function gravar(operacao) {
  if (!navigator.onLine) {
    showToast('Sem internet. Nada foi salvo.', 'error');
    return false;
  }
  try {
    await operacao();
    return true;
  } catch (erro) {
    console.error(erro);
    showToast(erro.code === 'permission-denied'
      ? 'Esta conta não tem permissão para alterar.'
      : 'Não foi possível salvar. Tente novamente.', 'error');
    return false;
  }
}

/** Salva campos em config/site sem mexer nos demais */
function salvarSite(campos) {
  return gravar(() => refSite().set(campos, { merge: true }));
}

/** Acompanha os horários ocupados de uma data */
function ouvirOcupados(data, renderizar) {
  if (pararOcupados) pararOcupados();
  pararOcupados = null;
  horariosOcupados = null;
  renderizar();
  if (!data) return;
  pararOcupados = db.collection('ocupados').where('data', '==', data).onSnapshot(snap => {
    horariosOcupados = new Set(snap.docs.map(d => d.data().horario));
    renderizar();
  }, erroLeitura);
}

function ouvirProdutos(renderizar) {
  db.collection('produtos').orderBy('criado').onSnapshot(snap => {
    produtos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderizar();
  }, erroLeitura);
}

function escaparHTML(texto) {
  const mapa = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
  return String(texto ?? '').replace(/[&<>"']/g, c => mapa[c]);
}

/** Data de hoje (AAAA-MM-DD) no fuso do aparelho */
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/** Reduz a imagem para caber em um documento do Firestore (máx. 1 MB) */
async function reduzirImagem(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let qualidade = 0.85;
    let resultado = canvas.toDataURL('image/jpeg', qualidade);
    while (resultado.length > 900000 && qualidade > 0.3) {
      qualidade -= 0.15;
      resultado = canvas.toDataURL('image/jpeg', qualidade);
    }
    return resultado;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Exibe toast de notificação */
function showToast(msg, type = 'info') {
  const existing = document.querySelectorAll('.toast-notification');
  if (existing.length >= 5) existing[0].remove();

  const icons = { success:'fa-check-circle', error:'fa-times-circle', info:'fa-info-circle' };
  const colors = {
    success:'linear-gradient(135deg,#2ecc71,#27ae60)',
    error:'linear-gradient(135deg,#e74c3c,#c0392b)',
    info:'linear-gradient(135deg,#3498db,#2980b9)'
  };

  const t = document.createElement('div');
  t.className = `toast-notification toast-${type}`;
  t.innerHTML = `<i class="fas ${icons[type]||icons.info}"></i><span>${escaparHTML(msg)}</span>`;
  Object.assign(t.style, {
    position:'fixed', bottom:`${20+existing.length*70}px`, right:'20px',
    padding:'14px 24px', borderRadius:'10px', color:'#fff', fontSize:'.9rem',
    fontWeight:'500', display:'flex', alignItems:'center', gap:'10px',
    zIndex:'10000', boxShadow:'0 4px 20px rgba(0,0,0,.3)',
    transform:'translateX(120%)', transition:'transform .4s cubic-bezier(.22,1,.36,1)',
    maxWidth:'380px', background: colors[type]||colors.info
  });
  document.body.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.style.transform = 'translateX(0)'));
  setTimeout(() => { t.style.transform = 'translateX(120%)'; setTimeout(() => t.remove(), 400); }, 3000);
}

function formatCurrency(v) {
  const n = parseFloat(v);
  return isNaN(n) ? 'R$ 0,00' : `R$ ${n.toFixed(2).replace('.',',')}`;
}

function formatPhone(num) {
  if (!num) return '';
  let d = num.replace(/\D/g, '');
  if (d.length > 0 && !d.startsWith('55')) d = '55' + d;
  return d;
}

function formatDateBR(ds) {
  if (!ds) return '';
  const p = ds.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : ds;
}

function getDayOfWeek(ds) {
  if (!ds) return '';
  const dias = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  return dias[new Date(ds + 'T12:00:00').getDay()] || '';
}

/** Gera array de horários HH:MM a cada 30min */
function gerarSlots(inicio, fim) {
  const slots = [];
  const [sh, sm] = inicio.split(':').map(Number);
  const [eh, em] = fim.split(':').map(Number);
  let cur = sh * 60 + sm;
  const end = eh * 60 + em;
  while (cur < end) {
    const h = Math.floor(cur/60), m = cur%60;
    slots.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
    cur += 30;
  }
  return slots;
}

function todosSlots() {
  return [
    ...gerarSlots(getData('horario_manha_abre'), getData('horario_manha_fecha')),
    ...gerarSlots(getData('horario_tarde_abre'), getData('horario_tarde_fecha'))
  ];
}


// ═══════════════════════════════════════════
//  PÁGINA DO CLIENTE (index.html)
// ═══════════════════════════════════════════

function initCliente() {
  const anoEl = document.getElementById('footer-ano');
  if (anoEl) anoEl.textContent = new Date().getFullYear();

  const statusTexto = document.getElementById('status-texto');
  if (statusTexto) statusTexto.textContent = 'Carregando...';

  document.getElementById('aviso-fechar')?.addEventListener('click', () => {
    avisoFechado = getData('aviso_texto');
    document.getElementById('aviso-banner')?.setAttribute('hidden','');
  });
  document.getElementById('pix-copiar-btn')?.addEventListener('click', copiarPix);
  initDatePicker();

  // Cada mudança feita no painel chega aqui sozinha
  refSite().onSnapshot(doc => {
    site = doc.data() || {};
    siteCarregado = true;
    renderSite();
    renderSlots();
  }, erroLeitura);

  refPix().onSnapshot(doc => {
    pixQrcode = doc.data()?.qrcode || '';
    renderQrcode();
  }, erroLeitura);

  ouvirProdutos(renderProdutos);
}

let avisoFechado = null;   // texto do aviso que o cliente fechou

function renderSite() {
  // 1. Status (Aberto/Fechado)
  const status = getData('barbearia_status');
  const indicador = document.getElementById('status-indicador');
  const statusTexto = document.getElementById('status-texto');
  if (indicador) {
    indicador.classList.remove('status-indicador--aberto','status-indicador--fechado');
    indicador.classList.add(status === 'aberto' ? 'status-indicador--aberto' : 'status-indicador--fechado');
  }
  if (statusTexto) statusTexto.textContent = status === 'aberto' ? 'Aberto' : 'Fechado';

  // 2. Atividade (Livre/Cortando)
  const atividade = getData('barbearia_atividade');
  const atividadeEl = document.getElementById('atividade-indicador');
  const atividadeIcone = document.getElementById('atividade-icone');
  const atividadeTexto = document.getElementById('atividade-texto');
  if (atividadeEl) {
    atividadeEl.classList.remove('atividade-indicador--livre','atividade-indicador--cortando');
    atividadeEl.classList.add(atividade === 'livre' ? 'atividade-indicador--livre' : 'atividade-indicador--cortando');
  }
  if (atividadeIcone) {
    atividadeIcone.className = atividade === 'livre' ? 'fa-solid fa-check-circle atividade-indicador__icone' : 'fa-solid fa-scissors atividade-indicador__icone';
  }
  if (atividadeTexto) atividadeTexto.textContent = atividade === 'livre' ? 'Livre' : 'Cortando no momento';

  // 3. Horários de funcionamento
  const setSpan = (id, key) => { const el = document.getElementById(id); if (el) el.textContent = getData(key); };
  setSpan('horario-manha-abre', 'horario_manha_abre');
  setSpan('horario-manha-fecha', 'horario_manha_fecha');
  setSpan('horario-tarde-abre', 'horario_tarde_abre');
  setSpan('horario-tarde-fecha', 'horario_tarde_fecha');

  // 4. Aviso
  const avisoTexto = getData('aviso_texto');
  const avisoAtivo = getData('aviso_ativo');
  const banner = document.getElementById('aviso-banner');
  if (banner) {
    const mostrar = avisoAtivo === 'true' && avisoTexto.trim() && avisoTexto !== avisoFechado;
    banner.toggleAttribute('hidden', !mostrar);
    const textoEl = document.getElementById('aviso-texto');
    if (textoEl) textoEl.textContent = avisoTexto;
  }

  // 5. Preço
  const precoEl = document.getElementById('preco-corte-valor');
  if (precoEl) {
    const preco = parseFloat(getData('preco_corte'));
    precoEl.textContent = isNaN(preco) ? '35,00' : preco.toFixed(2).replace('.',',');
  }

  // 6. PIX
  const pixKey = document.getElementById('pix-key');
  if (pixKey) pixKey.textContent = getData('pix_chave') || 'Nenhuma chave cadastrada';

  // 7. Links sociais
  const wp = getData('whatsapp_numero');
  const ig = getData('instagram_link');
  const fb = getData('facebook_link');
  const setLink = (id, href) => { const el = document.getElementById(id); if (el) el.href = href || '#'; };
  const wpLink = wp ? `https://wa.me/${formatPhone(wp)}` : '';
  setLink('footer-whatsapp', wpLink);
  setLink('whatsapp-flutuante', wpLink);
  setLink('footer-instagram', ig);
  setLink('footer-facebook', fb);
}

function renderQrcode() {
  const qrcodeDiv = document.getElementById('qrcode-img');
  if (!qrcodeDiv) return;
  qrcodeDiv.innerHTML = pixQrcode
    ? `<img src="${escaparHTML(pixQrcode)}" alt="QR Code PIX" style="width:100%;height:100%;object-fit:contain;">`
    : '<i class="fa-solid fa-qrcode"></i><span>QR Code PIX</span>';
}

async function copiarPix() {
  const pixChave = getData('pix_chave');
  if (!pixChave) return;
  try {
    await navigator.clipboard.writeText(pixChave);
  } catch {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = pixChave;
    ta.style.cssText = 'position:fixed;top:-9999px;opacity:0';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
  }
  const copiarBtn = document.getElementById('pix-copiar-btn');
  copiarBtn.classList.add('copiado');
  showToast('Chave PIX copiada!', 'success');
  setTimeout(() => copiarBtn.classList.remove('copiado'), 2000);
}

function renderProdutos() {
  const prodGrid = document.getElementById('produtos-grid');
  if (!prodGrid) return;
  document.getElementById('produtos-vazio')?.toggleAttribute('hidden', produtos.length > 0);
  // 'animate-in': os cards chegam depois da animação de scroll ser configurada
  prodGrid.innerHTML = produtos.map(p => `
    <div class="produto-card animate-in">
      <img src="${escaparHTML(p.imagem)}" alt="${escaparHTML(p.nome)}" loading="lazy">
      <div class="produto-info">
        <div class="produto-nome">${escaparHTML(p.nome)}</div>
        <div class="produto-preco">${formatCurrency(p.preco)}</div>
      </div>
    </div>`).join('');
}

function initDatePicker() {
  const dp = document.getElementById('data-agendamento');
  if (!dp) return;
  dp.min = hoje();
  dp.value = hoje();
  ouvirOcupados(dp.value, renderSlots);
  dp.addEventListener('change', () => ouvirOcupados(dp.value, renderSlots));
}

function renderSlots() {
  const data = document.getElementById('data-agendamento')?.value;
  const grid = document.getElementById('horarios-grid');
  const msg = document.getElementById('horarios-mensagem');
  if (!grid) return;
  grid.innerHTML = '';

  if (!data) {
    if (msg) msg.removeAttribute('hidden');
    return;
  }
  if (msg) msg.setAttribute('hidden','');

  if (!siteCarregado || !horariosOcupados) {
    grid.innerHTML = '<p class="slot-aviso">Carregando horários...</p>';
    return;
  }

  const slots = todosSlots();
  if (slots.length === 0) {
    grid.innerHTML = '<p class="slot-aviso">Nenhum horário configurado.</p>';
    return;
  }

  const status = getData('barbearia_status');

  slots.forEach(hora => {
    const btn = document.createElement('button');
    btn.className = 'slot-horario';
    btn.textContent = hora;
    const ocupado = horariosOcupados.has(hora);

    if (ocupado || status === 'fechado') {
      btn.classList.add('indisponivel');
      btn.disabled = true;
      btn.title = ocupado ? 'Horário indisponível' : 'Barbearia fechada';
    } else {
      btn.classList.add('disponivel');
      btn.title = 'Clique para agendar';
      btn.addEventListener('click', () => abrirModal(data, hora));
    }
    grid.appendChild(btn);
  });
}

// 10. Modal de agendamento (usa o modal estático do HTML)
function abrirModal(data, hora) {
  const modal = document.getElementById('modal-agendamento');
  if (!modal) return;

  // Dados do cliente (só vão na mensagem; "ocupados" é público e não os guarda)
  const campoNome = document.getElementById('cliente-nome');
  const nome = campoNome.value.trim();
  const apelido = document.getElementById('cliente-apelido').value.trim();
  if (!nome) {
    showToast('Informe seu nome para agendar.', 'error');
    campoNome.focus();
    return;
  }

  const dataFormatada = formatDateBR(data);
  const diaSemana = getDayOfWeek(data);

  document.getElementById('modal-nome').textContent = nome;
  document.getElementById('modal-apelido').textContent = apelido;
  document.getElementById('modal-apelido-item').hidden = !apelido;
  document.getElementById('modal-data').textContent = `${dataFormatada} (${diaSemana})`;
  document.getElementById('modal-horario').textContent = hora;

  // WhatsApp link
  const wpNum = getData('whatsapp_numero');
  const mensagem = [
    'Olá! Gostaria de agendar um horário.',
    '',
    `Nome: ${nome}`,
    ...(apelido ? [`Apelido: ${apelido}`] : []),
    `Dia: ${dataFormatada} (${diaSemana})`,
    `Horário: ${hora}`,
    '',
    'Aguardo confirmação!'
  ].join('\n');
  const wpBtn = document.getElementById('modal-whatsapp-btn');
  if (wpBtn) {
    const link = wpNum ? `https://wa.me/${formatPhone(wpNum)}?text=${encodeURIComponent(mensagem)}` : '#';
    wpBtn.href = link;
    // onclick (e não addEventListener) para não acumular horários abertos antes
    wpBtn.onclick = e => {
      e.preventDefault();
      if (!wpNum) return showToast('WhatsApp não configurado. Entre em contato diretamente.', 'error');
      reservar(data, hora, link);
    };
  }

  // Mostrar modal
  modal.removeAttribute('hidden');
  requestAnimationFrame(() => modal.classList.add('ativo'));
  document.body.style.overflow = 'hidden';

  // Fechar
  document.getElementById('modal-fechar')?.addEventListener('click', fecharModal, { once: true });
  modal.querySelector('.modal__backdrop')?.addEventListener('click', fecharModal, { once: true });
  const escHandler = e => { if (e.key === 'Escape') { fecharModal(); document.removeEventListener('keydown', escHandler); } };
  document.addEventListener('keydown', escHandler);
}

/** Reserva o horário e só então abre o WhatsApp */
async function reservar(data, hora, link) {
  if (!navigator.onLine) return showToast('Sem internet. Tente novamente.', 'error');
  // A aba precisa ser aberta no clique, senão o navegador a bloqueia
  const aba = window.open('', '_blank');
  fecharModal();
  try {
    await refOcupado(data, hora).set({ data, horario: hora });
  } catch (erro) {
    console.error(erro);
    if (aba) aba.close();
    showToast(erro.code === 'permission-denied'
      ? 'Este horário não está mais disponível. Escolha outro.'
      : 'Não foi possível reservar. Tente novamente.', 'error');
    return;
  }
  showToast('Agendamento solicitado! Confirme pelo WhatsApp.', 'success');
  if (aba) {
    aba.opener = null;
    aba.location.href = link;
  } else {
    window.location.href = link;
  }
}

function fecharModal() {
  const modal = document.getElementById('modal-agendamento');
  if (!modal) return;
  modal.classList.remove('ativo');
  document.body.style.overflow = '';
  setTimeout(() => modal.setAttribute('hidden',''), 300);
}


// ═══════════════════════════════════════════
//  PÁGINA ADMIN (admin.html)
// ═══════════════════════════════════════════

function initAdmin() {
  // Ano no footer
  const anoEl = document.getElementById('ano-atual');
  if (anoEl) anoEl.textContent = new Date().getFullYear();

  document.getElementById('btn-sair')?.addEventListener('click', () => auth.signOut());

  // Sem login, volta para a tela de entrada
  let iniciado = false;
  auth.onAuthStateChanged(usuario => {
    if (!usuario) return window.location.replace('Login.html');
    if (iniciado) return;
    iniciado = true;
    iniciarPainel();
  });
}

function iniciarPainel() {
  initToggleStatus();
  initToggleAtividade();
  initHorarios();
  initPreco();
  initPix();
  initAviso();
  initAgenda();
  initProdutos();
  initRedes();

  refSite().onSnapshot(doc => {
    site = doc.data() || {};
    siteCarregado = true;
    preencherPainel();
    renderAdminSlots();
    document.getElementById('admin-carregando')?.remove();
    document.querySelector('.admin-main')?.removeAttribute('style');
  }, erroLeitura);

  refPix().onSnapshot(doc => {
    pixQrcode = doc.data()?.qrcode || '';
    mostrarPreview('pix-qrcode-preview', 'upload-preview-pix', 'upload-placeholder-pix', pixQrcode);
  }, erroLeitura);

  ouvirProdutos(renderProdutosAdmin);
}

// Campo do painel → chave no banco
const CAMPOS = {
  'horario-manha-abre':  'horario_manha_abre',
  'horario-manha-fecha': 'horario_manha_fecha',
  'horario-tarde-abre':  'horario_tarde_abre',
  'horario-tarde-fecha': 'horario_tarde_fecha',
  'preco-corte':         'preco_corte',
  'pix-chave':           'pix_chave',
  'aviso-texto':         'aviso_texto',
  'whatsapp-numero':     'whatsapp_numero',
  'instagram-link':      'instagram_link',
  'facebook-link':       'facebook_link'
};
const ultimoValor = {};

/** Mostra os dados do banco sem apagar o que está sendo digitado */
function preencherPainel() {
  Object.entries(CAMPOS).forEach(([id, key]) => {
    const valor = getData(key);
    if (ultimoValor[key] === valor) return;
    ultimoValor[key] = valor;
    const el = document.getElementById(id);
    if (el) el.value = valor;
  });

  const avisoAtivo = getData('aviso_ativo');
  if (ultimoValor.aviso_ativo !== avisoAtivo) {
    ultimoValor.aviso_ativo = avisoAtivo;
    const toggle = document.getElementById('toggle-aviso');
    if (toggle) toggle.checked = avisoAtivo === 'true';
    atualizarBadgeAviso();
  }

  mostrarStatus();
  mostrarAtividade();
}

function mostrarPreview(imgId, wrapperId, placeholderId, src) {
  const img = document.getElementById(imgId);
  if (img) img.src = src;
  document.getElementById(wrapperId)?.classList.toggle('ativo', !!src);
  const placeholder = document.getElementById(placeholderId);
  if (placeholder) placeholder.style.display = src ? 'none' : '';
}

// 1. Toggle Status
function mostrarStatus() {
  const aberto = getData('barbearia_status') === 'aberto';
  const texto = aberto ? 'Aberto' : 'Fechado';
  document.getElementById('toggle-status').checked = aberto;
  document.getElementById('status-texto').textContent = texto;
  const indicator = document.getElementById('indicator-status');
  indicator.classList.toggle('ativo', aberto);
  indicator.querySelector('.indicator-text').textContent = texto;
}

function initToggleStatus() {
  const toggle = document.getElementById('toggle-status');
  toggle?.addEventListener('change', async () => {
    const aberto = toggle.checked;
    if (await salvarSite({ barbearia_status: aberto ? 'aberto' : 'fechado' })) {
      showToast(`Barbearia marcada como ${aberto ? 'Aberta' : 'Fechada'}`, aberto ? 'success' : 'info');
    }
    mostrarStatus(); // se falhou, o botão volta ao estado real
  });
}

// 2. Toggle Atividade
function mostrarAtividade() {
  const cortando = getData('barbearia_atividade') === 'cortando';
  const texto = cortando ? 'Cortando' : 'Livre';
  document.getElementById('toggle-atividade').checked = cortando;
  document.getElementById('atividade-texto').textContent = texto;
  const indicator = document.getElementById('indicator-atividade');
  indicator.classList.toggle('ativo', !cortando); // Livre = ativo (verde)
  indicator.querySelector('.indicator-text').textContent = texto;
}

function initToggleAtividade() {
  const toggle = document.getElementById('toggle-atividade');
  toggle?.addEventListener('change', async () => {
    const cortando = toggle.checked;
    if (await salvarSite({ barbearia_atividade: cortando ? 'cortando' : 'livre' })) {
      showToast(`Status: ${cortando ? 'Cortando no momento' : 'Livre'}`, 'info');
    }
    mostrarAtividade();
  });
}

// 3. Horários
function initHorarios() {
  document.getElementById('btn-salvar-horarios')?.addEventListener('click', async () => {
    const ma = document.getElementById('horario-manha-abre')?.value;
    const mf = document.getElementById('horario-manha-fecha')?.value;
    const ta = document.getElementById('horario-tarde-abre')?.value;
    const tf = document.getElementById('horario-tarde-fecha')?.value;

    if (ma >= mf) return showToast('Horário de abertura da manhã deve ser antes do fechamento.', 'error');
    if (ta >= tf) return showToast('Horário de abertura da tarde deve ser antes do fechamento.', 'error');

    if (await salvarSite({
      horario_manha_abre: ma, horario_manha_fecha: mf,
      horario_tarde_abre: ta, horario_tarde_fecha: tf
    })) showToast('Horários salvos com sucesso!', 'success');
  });
}

// 4. Preço
function initPreco() {
  const input = document.getElementById('preco-corte');

  document.getElementById('btn-salvar-preco')?.addEventListener('click', async () => {
    const v = parseFloat(input?.value);
    if (isNaN(v) || v < 0) return showToast('Informe um preço válido.', 'error');
    if (await salvarSite({ preco_corte: v.toFixed(2) })) showToast(`Preço atualizado: ${formatCurrency(v)}`, 'success');
  });
}

// 5. PIX
function initPix() {
  const chaveInput = document.getElementById('pix-chave');
  const qrUpload = document.getElementById('pix-qrcode-upload');

  // Upload novo QR
  qrUpload?.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    let qrcode;
    try {
      qrcode = await reduzirImagem(file);
    } catch {
      return showToast('Selecione uma imagem válida.', 'error');
    } finally {
      qrUpload.value = '';
    }
    if (await gravar(() => refPix().set({ qrcode }))) showToast('QR Code salvo!', 'success');
  });

  // Remover QR
  document.getElementById('btn-remover-qrcode')?.addEventListener('click', async () => {
    if (await gravar(() => refPix().delete())) showToast('QR Code removido.', 'info');
  });

  // Salvar PIX
  document.getElementById('btn-salvar-pix')?.addEventListener('click', async () => {
    if (await salvarSite({ pix_chave: chaveInput?.value?.trim() || '' })) showToast('Dados PIX salvos!', 'success');
  });
}

// 6. Aviso
function atualizarBadgeAviso() {
  const badge = document.getElementById('aviso-status-badge');
  if (!badge) return;
  const ativo = !!document.getElementById('toggle-aviso')?.checked;
  badge.textContent = ativo ? 'Ativado' : 'Desativado';
  badge.classList.toggle('ativo', ativo);
  badge.classList.toggle('inativo', !ativo);
}

function initAviso() {
  const textarea = document.getElementById('aviso-texto');
  const toggle = document.getElementById('toggle-aviso');
  toggle?.addEventListener('change', atualizarBadgeAviso);

  document.getElementById('btn-salvar-aviso')?.addEventListener('click', async () => {
    if (await salvarSite({
      aviso_texto: textarea?.value || '',
      aviso_ativo: toggle?.checked ? 'true' : 'false'
    })) showToast('Aviso atualizado!', 'success');
  });
}

// 7. Agenda
function initAgenda() {
  const dp = document.getElementById('agenda-data');
  if (!dp) return;

  dp.value = hoje();
  ouvirOcupados(dp.value, renderAdminSlots);
  dp.addEventListener('change', () => ouvirOcupados(dp.value, renderAdminSlots));

  document.getElementById('btn-liberar-todos')?.addEventListener('click', async () => {
    const data = dp.value;
    if (!data || !horariosOcupados) return;
    const lote = db.batch();
    horariosOcupados.forEach(h => lote.delete(refOcupado(data, h)));
    if (await gravar(() => lote.commit())) showToast('Todos os horários do dia foram liberados.', 'success');
  });

  document.getElementById('btn-bloquear-todos')?.addEventListener('click', async () => {
    const data = dp.value;
    if (!data) return;
    const lote = db.batch();
    todosSlots().forEach(h => lote.set(refOcupado(data, h), { data, horario: h }));
    if (await gravar(() => lote.commit())) showToast('Todos os horários do dia foram bloqueados.', 'info');
  });
}

function renderAdminSlots() {
  const grid = document.getElementById('agenda-slots-grid');
  const data = document.getElementById('agenda-data')?.value;
  if (!grid) return;
  grid.innerHTML = '';
  if (!data) { grid.innerHTML = '<p class="slot-aviso">Selecione uma data.</p>'; return; }
  if (!siteCarregado || !horariosOcupados) { grid.innerHTML = '<p class="slot-aviso">Carregando horários...</p>'; return; }

  const slots = todosSlots();
  if (slots.length === 0) { grid.innerHTML = '<p class="slot-aviso">Configure os horários primeiro.</p>'; return; }

  slots.forEach(hora => {
    const btn = document.createElement('button');
    btn.className = 'slot-horario admin-slot';
    btn.textContent = hora;
    const ocupado = horariosOcupados.has(hora);
    btn.classList.add(ocupado ? 'indisponivel' : 'disponivel');

    btn.addEventListener('click', async () => {
      const ref = refOcupado(data, hora);
      const ok = await gravar(() => ocupado ? ref.delete() : ref.set({ data, horario: hora }));
      if (ok) showToast(`${hora} ${ocupado ? 'liberado' : 'bloqueado'}`, ocupado ? 'success' : 'info');
    });
    grid.appendChild(btn);
  });
}

// 8. Produtos
function initProdutos() {
  const nomeIn = document.getElementById('produto-nome');
  const precoIn = document.getElementById('produto-preco');
  const imgIn = document.getElementById('produto-imagem');
  const btnAdicionar = document.getElementById('btn-adicionar-produto');
  let imagem = '';

  const mostrarImagem = src => {
    imagem = src;
    mostrarPreview('produto-imagem-preview', 'upload-preview-produto', 'upload-placeholder-produto', src);
  };

  // Preview de imagem do produto
  imgIn?.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      mostrarImagem(await reduzirImagem(file));
    } catch {
      showToast('Selecione uma imagem válida.', 'error');
    }
    imgIn.value = '';
  });

  // Remover preview produto
  document.getElementById('btn-remover-produto-img')?.addEventListener('click', () => mostrarImagem(''));

  // Adicionar produto
  btnAdicionar?.addEventListener('click', async () => {
    const nome = nomeIn?.value?.trim();
    const preco = parseFloat(precoIn?.value);

    if (!nome) return showToast('Informe o nome do produto.', 'error');
    if (isNaN(preco) || preco < 0) return showToast('Informe um preço válido.', 'error');
    if (!imagem) return showToast('Selecione uma imagem.', 'error');

    btnAdicionar.disabled = true; // evita produto repetido em clique duplo
    const ok = await gravar(() => db.collection('produtos').add({
      nome, preco: preco.toFixed(2), imagem, criado: Date.now()
    }));
    btnAdicionar.disabled = false;
    if (!ok) return;

    nomeIn.value = '';
    precoIn.value = '';
    mostrarImagem('');
    showToast(`Produto "${nome}" adicionado!`, 'success');
  });
}

function renderProdutosAdmin() {
  const grid = document.getElementById('produtos-grid');
  if (!grid) return;
  grid.querySelectorAll('.produto-item').forEach(i => i.remove());

  const vazioEl = document.getElementById('produto-vazio');
  if (vazioEl) vazioEl.style.display = produtos.length ? 'none' : '';

  produtos.forEach(p => {
    const item = document.createElement('div');
    item.className = 'produto-item';
    item.innerHTML = `
      <img src="${escaparHTML(p.imagem)}" alt="${escaparHTML(p.nome)}" class="produto-thumb">
      <div class="produto-item-info">
        <span class="produto-item-nome">${escaparHTML(p.nome)}</span>
        <span class="produto-item-preco">${formatCurrency(p.preco)}</span>
      </div>
      <button class="btn-danger btn-remover-produto" title="Remover">
        <i class="fas fa-trash"></i>
      </button>`;

    item.querySelector('.btn-remover-produto').addEventListener('click', async () => {
      if (await gravar(() => db.collection('produtos').doc(p.id).delete())) {
        showToast(`Produto "${p.nome}" removido.`, 'info');
      }
    });

    grid.appendChild(item);
  });
}

// 9. Redes Sociais
function initRedes() {
  const wpIn = document.getElementById('whatsapp-numero');
  const igIn = document.getElementById('instagram-link');
  const fbIn = document.getElementById('facebook-link');

  document.getElementById('btn-salvar-redes')?.addEventListener('click', async () => {
    if (await salvarSite({
      whatsapp_numero: wpIn?.value?.trim() || '',
      instagram_link: igIn?.value?.trim() || '',
      facebook_link: fbIn?.value?.trim() || ''
    })) showToast('Redes sociais salvas!', 'success');
  });
}


// ═══════════════════════════════════════════
//  INICIALIZAÇÃO
// ═══════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  // Detecta a página
  const isAdmin = document.getElementById('toggle-status') !== null
               || window.location.pathname.includes('admin');

  if (isAdmin) {
    initAdmin();
  } else {
    initCliente();
  }

  console.log(isAdmin ? '🔧 Painel admin inicializado' : '🏪 Página do cliente inicializada');
});
