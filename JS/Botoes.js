/**
 * ============================================================
 *  BARBEARIA PREMIUM — Interações de UI, Animações e Utilitários
 * ============================================================
 */

// ── Efeito Ripple nos botões ──
function initRippleEffect() {
  const selectors = '.btn-salvar, .btn-acao, .btn-primary, .btn-secondary, .btn-danger, .modal__btn-whatsapp, .btn-adicionar-produto, .btn-voltar';
  document.querySelectorAll(selectors).forEach(btn => {
    if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
    btn.style.overflow = 'hidden';

    btn.addEventListener('click', function(e) {
      const ripple = document.createElement('span');
      const rect = this.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      Object.assign(ripple.style, {
        width: `${size}px`, height: `${size}px`,
        left: `${e.clientX - rect.left - size/2}px`,
        top: `${e.clientY - rect.top - size/2}px`,
        position: 'absolute', borderRadius: '50%',
        background: 'rgba(255,255,255,.35)',
        transform: 'scale(0)', animation: 'rippleAnim .6s ease-out',
        pointerEvents: 'none'
      });
      this.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove());
    });
  });

  if (!document.getElementById('ripple-css')) {
    const s = document.createElement('style');
    s.id = 'ripple-css';
    s.textContent = '@keyframes rippleAnim { to { transform: scale(4); opacity: 0; } }';
    document.head.appendChild(s);
  }
}

// ── Animações de scroll (Intersection Observer) ──
function initScrollAnimations() {
  const targets = document.querySelectorAll('.secao, .admin-card, .preco-card, .pix-card, .produto-card');
  if (!targets.length) return;

  if (!document.getElementById('scroll-anim-css')) {
    const s = document.createElement('style');
    s.id = 'scroll-anim-css';
    s.textContent = `
      .secao, .preco-card, .pix-card, .produto-card {
        opacity: 0; transform: translateY(30px);
        transition: opacity .6s ease-out, transform .6s ease-out;
      }
      .animate-in { opacity: 1 !important; transform: translateY(0) !important; }
    `;
    document.head.appendChild(s);
  }

  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('animate-in');
        obs.unobserve(e.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  targets.forEach(t => {
    // Não anima cards admin (ficam visíveis direto)
    if (!t.classList.contains('admin-card')) obs.observe(t);
  });
}

// ── Scroll suave para âncoras ──
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', function(e) {
      const id = this.getAttribute('href');
      if (!id || id === '#' || !id.startsWith('#')) return; // o link pode ter mudado
      const target = document.querySelector(id);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

// ── Efeito scroll no header ──
function initHeaderScrollEffect() {
  const header = document.querySelector('.hero, .admin-header');
  if (!header || header.classList.contains('admin-header')) return;
  // Apenas para a hero — adiciona classe quando rola
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        header.classList.toggle('scrolled', window.scrollY > 50);
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });
}

// ── Formatação de inputs de preço ──
function initPriceInputs() {
  document.querySelectorAll('input[type="number"][step]').forEach(input => {
    input.addEventListener('blur', e => {
      const n = parseFloat(e.target.value);
      if (!isNaN(n) && n >= 0) e.target.value = n.toFixed(2);
    });
  });
}

// ── Atalhos de teclado (Admin: Ctrl+S) ──
function initKeyboardShortcuts() {
  const isAdmin = document.getElementById('toggle-status') !== null
               || window.location.pathname.includes('admin');
  if (!isAdmin) return;

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      const section = document.activeElement?.closest('.admin-card, section');
      if (section) {
        const btn = section.querySelector('.btn-salvar');
        if (btn) { btn.click(); return; }
      }
      if (typeof showToast === 'function')
        showToast('Foque em uma seção e pressione Ctrl+S para salvar.', 'info');
    }
  });
}

// ── Drag & Drop visual nos uploads ──
function initUploadAreas() {
  document.querySelectorAll('.upload-area').forEach(area => {
    ['dragenter','dragover'].forEach(evt => {
      area.addEventListener(evt, e => {
        e.preventDefault();
        area.style.borderColor = '#c8a97e';
        area.style.background = 'rgba(200,169,126,.06)';
      });
    });
    ['dragleave','drop'].forEach(evt => {
      area.addEventListener(evt, e => {
        e.preventDefault();
        area.style.borderColor = '';
        area.style.background = '';
      });
    });
  });
}

// ═══════════════════════════════════════════
//  INICIALIZAÇÃO
// ═══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  initRippleEffect();
  initScrollAnimations();
  initSmoothScroll();
  initHeaderScrollEffect();
  initPriceInputs();
  initKeyboardShortcuts();
  initUploadAreas();
});
