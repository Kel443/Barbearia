/**
 * ============================================================
 *  BARBEARIA PREMIUM — Login do barbeiro
 * ============================================================
 */

const form = document.getElementById('loginForm');
const emailIn = document.getElementById('email');
const senhaIn = document.getElementById('password');
const botao = form.querySelector('.Entrar');
const mensagem = document.getElementById('login-mensagem');

const ERROS = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/operation-not-allowed': 'O login por e-mail e senha não está ativado no Firebase.'
};

function mostrarErro(erro) {
  console.error(erro);
  mensagem.textContent = ERROS[erro.code] || 'Algo deu errado. Tente novamente.';
}

// Quem já está logado (ou acabou de entrar) vai direto para o painel
auth.onAuthStateChanged(usuario => {
  if (usuario) window.location.replace('admin.html');
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  mensagem.textContent = '';
  botao.disabled = true;
  try {
    await auth.signInWithEmailAndPassword(emailIn.value.trim(), senhaIn.value);
  } catch (erro) {
    mostrarErro(erro);
    botao.disabled = false;
  }
});

document.getElementById('recuperar-senha').addEventListener('click', async e => {
  e.preventDefault();
  const email = emailIn.value.trim();
  if (!email) {
    mensagem.textContent = 'Digite seu e-mail acima e clique novamente.';
    emailIn.focus();
    return;
  }
  try {
    auth.languageCode = 'pt-BR';
    await auth.sendPasswordResetEmail(email);
    mensagem.textContent = 'Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.';
  } catch (erro) {
    mostrarErro(erro);
  }
});
