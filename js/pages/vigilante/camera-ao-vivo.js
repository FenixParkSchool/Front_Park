//Arquivo: Front_Park/js/pages/vigilante/camera-ao-vivo.js
// Painel "Câmera ao vivo" (só para a demo da portaria): mostra o vídeo MJPEG e o status que o
// alpr_park publica em http://127.0.0.1:<porta> (experiments/demo_portaria.py --stream) e prova
// que a API gravou a leitura, achando o mesmo idEventoAlpr no GET /eventos-alpr.
// Só liga com ?camera=local (ou ?camera=local:<porta>) na URL: sem isso, nada vai para 127.0.0.1.
import { recarregarLeituras } from './alpr.js';
import { montarProva, portaDaCamera } from './camera-prova.js';

const INTERVALO_MS = 1_000; // status local: não conta no limite da API
const INTERVALO_DESCONECTADO_MS = 5_000;
const FALHAS_PARA_DESCONECTAR = 3;
const TIMEOUT_MS = 1_500;
const NOVA_TENTATIVA_MS = 1_500; // evento ainda não apareceu na lista (atraso de réplica)
const DESTAQUE_MS = 4_000;

let base = '';
let el = {};
let conectado = null; // null = ainda tentando a 1ª vez
let falhas = 0;
let chaveVista = null; // seq + estado da última leitura já mostrada

const esperar = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });

function marcarConectado() {
  falhas = 0;
  if (conectado) return;
  conectado = true;
  el.status.textContent = '● ao vivo';
  el.status.className = 'alpr-live-status alpr-live-on';
  el.video.src = `${base}/video.mjpg?_=${Date.now()}`; // 1ª vez ou reconexão (força uma conexão nova)
}

function marcarDesconectado() {
  if (conectado === false) return;
  conectado = false;
  falhas = FALHAS_PARA_DESCONECTAR;
  el.status.textContent = 'câmera desconectada';
  el.status.className = 'alpr-live-status alpr-live-off';
  el.video.removeAttribute('src');
}

// Monta o card com textContent: nada vindo da rede vira HTML.
function mostrar(prova) {
  el.prova.className = `alpr-prova alpr-prova-${prova.classe}`;
  const filhos = [];
  if (prova.titulo) {
    const titulo = document.createElement('div');
    titulo.className = 'alpr-prova-titulo';
    titulo.textContent = prova.titulo;
    filhos.push(titulo);
  }
  if (prova.placa) {
    const placa = document.createElement('div');
    placa.className = 'alpr-prova-placa alpr-placa';
    placa.textContent = prova.placa;
    filhos.push(placa);
  }
  for (const linha of prova.linhas) {
    const p = document.createElement('p');
    p.className = linha.startsWith('✓') ? 'alpr-prova-api' : 'alpr-prova-linha';
    p.textContent = linha;
    filhos.push(p);
  }
  el.prova.replaceChildren(...filhos);
}

function destacarNaLista(id) {
  const item = document.querySelector(`#listaAlpr article[data-id="${CSS.escape(String(id))}"]`);
  if (!item) return;
  item.classList.add('alpr-destaque');
  item.scrollIntoView({ block: 'nearest' });
  window.setTimeout(() => item.classList.remove('alpr-destaque'), DESTAQUE_MS);
}

async function buscarNoBanco(id) {
  const eventos = await recarregarLeituras();
  return eventos?.find((e) => e.idEventoAlpr === id) ?? null;
}

async function confirmarNoBanco(ultimo, chave) {
  const id = ultimo.idEventoAlpr;
  let evento = await buscarNoBanco(id);
  if (!evento) {
    await esperar(NOVA_TENTATIVA_MS);
    if (chave !== chaveVista) return; // já chegou outra leitura
    evento = await buscarNoBanco(id);
  }
  if (chave !== chaveVista) return;
  mostrar(montarProva(ultimo, evento));
  if (evento) destacarNaLista(id);
}

function tratarLeitura(ultimo) {
  if (!ultimo) return;
  // o mesmo seq passa de "consultando" para "pronto": cada mudança de estado conta como nova
  const chave = `${ultimo.seq}:${ultimo.pronto ? 1 : 0}:${ultimo.erro ? 1 : 0}`;
  if (chave === chaveVista) return;
  chaveVista = chave;

  mostrar(montarProva(ultimo)); // na hora: resposta do POST (ou "consultando")
  if (ultimo.pronto && !ultimo.erro && Number.isInteger(ultimo.idEventoAlpr)) {
    confirmarNoBanco(ultimo, chave).catch(() => {});
  }
}

async function consultar() {
  if (!document.hidden) { // aba escondida não consulta, como o alpr.js
    try {
      const resposta = await fetch(`${base}/status.json`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      const status = await resposta.json();
      marcarConectado();
      tratarLeitura(status?.ultimo ?? null);
    } catch {
      falhas += 1;
      if (falhas >= FALHAS_PARA_DESCONECTAR) marcarDesconectado();
    }
  }
  window.setTimeout(consultar, conectado === false ? INTERVALO_DESCONECTADO_MS : INTERVALO_MS);
}

export function initCameraAoVivo() {
  const porta = portaDaCamera(window.location.search);
  if (porta === null) return;

  el = {
    painel: document.getElementById('painelCameraAoVivo'),
    status: document.getElementById('statusCameraAoVivo'),
    video: document.getElementById('videoCameraAoVivo'),
    prova: document.getElementById('provaAlpr'),
  };
  if (!el.painel || !el.status || !el.video || !el.prova) return;

  base = `http://127.0.0.1:${porta}`;
  el.painel.hidden = false;
  el.video.addEventListener('error', () => {
    if (el.video.getAttribute('src')) marcarDesconectado();
  });
  consultar();
}
