// Onde os dados ficam: Firestore (com login) ou o próprio navegador (demonstração).
import { FIREBASE } from './config.js';
import { dadosDemo } from './demo.js';

const VERSAO = '13.4.0';
export const AJUSTES_PADRAO = { fixas: [], metodos: ['Inter', 'Nubank', 'Boleto', 'Pix'], regras: [], metas: {}, faturas: {}, parcelamentos: [], tetos: [], categorias: {}, salario: null, folga: null, separadas: {}, aporte: null, objetivos: [] };
export const demonstracao = !FIREBASE;

/**
 * Todo banco tem: iniciar({ usuario, dados }), salvarConta, salvarMes, salvarAjustes, salvarCategorias, importar.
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
      const antiga = D && !D.extratos && D.ajustes.fixas[0]?.nome === 'Aluguel' && D.ajustes.fixas[0].valor === 1800;
      if (!D || antiga) D = dadosDemo();
      D.extratos ||= {}; D.ajustes = { ...AJUSTES_PADRAO, ...D.ajustes };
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
    async salvarCategorias(ym, cats) { for (const id in cats) D.extratos[ym].itens[id].cat = cats[id]; gravar(); },
    // O primeiro arquivo importado substitui os dados fictícios.
    async limparFicticios() { if (D.ficticio) D = { meses: {}, extratos: {}, ajustes: { ...AJUSTES_PADRAO } }; gravar(); },
    async importar(novo) {
      Object.assign(D.meses, novo.meses);
      for (const ym in novo.extratos) D.extratos[ym] = { itens: { ...D.extratos[ym]?.itens, ...novo.extratos[ym].itens } };
      D.ajustes = novo.ajustes; gravar();
    },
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
  const extrato = ym => F.doc(db, 'usuarios', uid, 'extratos', ym);
  const ajustes = () => F.doc(db, 'usuarios', uid, 'config', 'ajustes');
  return {
    iniciar({ usuario, dados, erro }) {
      A.onAuthStateChanged(auth, u => {
        parar.forEach(f => f()); parar = [];
        uid = u?.uid;
        usuario(u && { nome: u.displayName || u.email, email: u.email });
        if (!u) return;
        const D = { meses: null, extratos: null, ajustes: null };
        const falhou = e => { erro(e); if (e.code === 'permission-denied') A.signOut(auth); };
        const avisar = () => { if (D.meses && D.extratos && D.ajustes) dados(structuredClone(D)); };
        parar = [
          F.onSnapshot(F.collection(db, 'usuarios', uid, 'meses'), s => { D.meses = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); avisar(); }, falhou),
          F.onSnapshot(F.collection(db, 'usuarios', uid, 'extratos'), s => { D.extratos = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); avisar(); }, falhou),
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
    salvarCategorias: (ym, cats) => F.setDoc(extrato(ym), { itens: Object.fromEntries(Object.entries(cats).map(([id, cat]) => [id, { cat }])) }, { merge: true }),
    importar(novo) {
      const lote = F.writeBatch(db);
      Object.entries(novo.meses).forEach(([ym, m]) => lote.set(mes(ym), m));
      Object.entries(novo.extratos).forEach(([ym, m]) => lote.set(extrato(ym), m, { merge: true }));
      lote.set(ajustes(), novo.ajustes);
      return lote.commit();
    }
  };
}
