// Onde os dados ficam: Firestore (com login) ou o próprio navegador (demonstração).
import { FIREBASE } from './config.js';
import { dadosDemo } from './demo.js';

const VERSAO = '13.4.0';
export const AJUSTES_PADRAO = { fixas: [], metodos: ['Inter', 'Nubank', 'Boleto', 'Pix'] };
export const demonstracao = !FIREBASE;

/**
 * Todo banco tem: iniciar({ usuario, dados }), salvarConta, salvarMes, salvarAjustes, importar.
 * `usuario(null)` pede login; `dados(D)` chega a cada mudança, inclusive as feitas em outro aparelho.
 */
export async function criarBanco() { return FIREBASE ? bancoFirebase() : bancoLocal(); }

function bancoLocal() {
  const CHAVE = 'minhas-contas-demo';
  let D, avisar;
  const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(D)); } catch { /* segue só em memória */ } avisar(structuredClone(D)); };
  return {
    iniciar({ usuario, dados }) {
      avisar = dados;
      try { D = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* sem armazenamento */ }
      D ||= dadosDemo();
      usuario({ nome: 'Demonstração' });
      gravar();
    },
    async salvarConta(ym, id, conta) {
      D.meses[ym] ||= { contas: {} };
      if (conta) D.meses[ym].contas[id] = conta; else delete D.meses[ym].contas[id];
      gravar();
    },
    async salvarMes(ym, contas) { D.meses[ym] = { contas }; gravar(); },
    async salvarAjustes(a) { D.ajustes = a; gravar(); },
    async importar(novo) { D = { meses: { ...D.meses, ...novo.meses }, ajustes: novo.ajustes }; gravar(); },
    async recomecar() { D = dadosDemo(); gravar(); }
  };
}

async function bancoFirebase() {
  const url = m => `https://www.gstatic.com/firebasejs/${VERSAO}/firebase-${m}.js`;
  const [{ initializeApp }, A, F] = await Promise.all([import(url('app')), import(url('auth')), import(url('firestore'))]);
  const app = initializeApp(FIREBASE), auth = A.getAuth(app);
  auth.languageCode = 'pt-BR';
  // Guarda uma cópia no aparelho para abrir rápido e funcionar sem internet.
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let uid, parar = [];
  const mes = ym => F.doc(db, 'usuarios', uid, 'meses', ym);
  const ajustes = () => F.doc(db, 'usuarios', uid, 'config', 'ajustes');
  return {
    iniciar({ usuario, dados, erro }) {
      A.onAuthStateChanged(auth, u => {
        parar.forEach(f => f()); parar = [];
        uid = u?.uid;
        usuario(u && { nome: u.displayName || u.email, email: u.email });
        if (!u) return;
        const D = { meses: null, ajustes: null };
        const falhou = e => { erro(e); if (e.code === 'permission-denied') A.signOut(auth); };
        const avisar = () => { if (D.meses && D.ajustes) dados(structuredClone(D)); };
        parar = [
          F.onSnapshot(F.collection(db, 'usuarios', uid, 'meses'), s => { D.meses = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); avisar(); }, falhou),
          F.onSnapshot(ajustes(), s => { D.ajustes = { ...AJUSTES_PADRAO, ...s.data() }; avisar(); }, falhou)
        ];
      });
    },
    entrar: () => A.signInWithPopup(auth, new A.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })),
    // Sair também apaga a cópia guardada neste aparelho.
    async sair() {
      const limite = new Promise((_, nao) => setTimeout(nao, 8000, new Error('pendente')));
      await Promise.race([F.waitForPendingWrites(db), limite]);
      parar.forEach(f => f()); parar = [];
      await A.signOut(auth);
      await F.terminate(db);
      await F.clearIndexedDbPersistence(db).catch(() => {});
      location.reload();
    },
    salvarConta: (ym, id, conta) => F.setDoc(mes(ym), { contas: { [id]: conta || F.deleteField() } }, { merge: true }),
    salvarMes: (ym, contas) => F.setDoc(mes(ym), { contas }),
    salvarAjustes: a => F.setDoc(ajustes(), a),
    importar(novo) {
      const lote = F.writeBatch(db);
      Object.entries(novo.meses).forEach(([ym, m]) => lote.set(mes(ym), m));
      lote.set(ajustes(), novo.ajustes);
      return lote.commit();
    }
  };
}
