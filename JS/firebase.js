/**
 * ============================================================
 *  BARBEARIA PREMIUM — Conexão com o Firebase
 *  Usado por index.html, admin.html e Login.html
 *  (Estas chaves são públicas; quem protege os dados é o
 *  arquivo firestore.rules)
 * ============================================================
 */

firebase.initializeApp({
  apiKey: 'AIzaSyBhYMl8odRCjgnq2TZSTiZq7E4O4ZeCpJw',
  authDomain: 'barbearia-f0b82.firebaseapp.com',
  projectId: 'barbearia-f0b82',
  storageBucket: 'barbearia-f0b82.firebasestorage.app',
  messagingSenderId: '549195677604',
  appId: '1:549195677604:web:eb26a7a33a658f66664b31'
});

const auth = firebase.auth();
const db = firebase.firestore ? firebase.firestore() : null; // Login.html não usa o banco
