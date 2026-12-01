import test from 'node:test';
import assert from 'node:assert/strict';
import { montarProva, portaDaCamera } from '../js/pages/vigilante/camera-prova.js';

const base = {
  seq: 5,
  placa: 'SNC1A23',
  instante: '2026-12-02T13:05:10Z',
  pronto: true,
  erro: false,
  titulo: 'AUTORIZADO',
  mensagem: 'Funcionário: Maria · Onix prata',
  autorizado: true,
  cadastrada: true,
  idEventoAlpr: 123,
};

test('montarProva: leitura ainda consultando a API', () => {
  const prova = montarProva({ ...base, pronto: false, idEventoAlpr: null });
  assert.equal(prova.classe, 'consultando');
  assert.equal(prova.titulo, 'Consultando a API...');
  assert.equal(prova.placa, 'SNC1A23');
});

test('montarProva: a API não respondeu', () => {
  const prova = montarProva({ ...base, erro: true, mensagem: 'timeout', idEventoAlpr: null });
  assert.equal(prova.classe, 'off');
  assert.equal(prova.titulo, 'A API não respondeu');
  assert.deepEqual(prova.linhas, ['timeout']);
});

test('montarProva: evento confirmado no banco usa a situação do banco e mostra a prova', () => {
  const evento = {
    idEventoAlpr: 123,
    placa: 'SNC1A23',
    capturadoEm: '2026-12-02T13:05:10Z',
    identificacao: { situacao: 'FUNCIONARIO', autorizado: true, mensagem: 'Funcionário: Maria' },
  };
  const prova = montarProva(base, evento);
  assert.equal(prova.classe, 'ok');
  assert.equal(prova.titulo, 'Autorizado');
  assert.equal(prova.linhas[0], 'Funcionário: Maria');
  assert.match(prova.linhas[1], /^✓ API recebeu · evento #123 gravado às \d{2}:\d{2}:\d{2}$/u);

  const naoCadastrada = montarProva({ ...base, autorizado: false }, {
    ...evento, identificacao: { situacao: 'NAO_CADASTRADO', autorizado: false, mensagem: 'Placa não cadastrada' },
  });
  assert.equal(naoCadastrada.classe, 'bad');
  assert.equal(naoCadastrada.titulo, 'Não cadastrada');
});

test('montarProva: sem o evento do banco mostra só a resposta do POST', () => {
  const semId = montarProva({ ...base, idEventoAlpr: null, autorizado: false, cadastrada: true });
  assert.equal(semId.classe, 'warn');
  assert.ok(semId.linhas.includes('API respondeu · id do evento não informado'));
  assert.ok(!semId.linhas.some((l) => l.includes('gravado')));

  const naoAchou = montarProva(base, null);
  assert.equal(naoAchou.classe, 'ok');
  assert.ok(naoAchou.linhas.includes('✓ API recebeu · evento #123'));
  assert.ok(!naoAchou.linhas.some((l) => l.includes('gravado')));

  // evento de outro id não conta como confirmação
  const outro = montarProva(base, { idEventoAlpr: 999, identificacao: { situacao: 'FUNCIONARIO' } });
  assert.ok(!outro.linhas.some((l) => l.includes('gravado')));
});

test('montarProva: antes da 1ª placa', () => {
  assert.equal(montarProva(null).classe, 'vazia');
});

test('portaDaCamera: só liga com ?camera=local ou local:<porta>', () => {
  assert.equal(portaDaCamera(''), null);
  assert.equal(portaDaCamera('?camera=remota'), null);
  assert.equal(portaDaCamera('?camera=local'), 8765);
  assert.equal(portaDaCamera('?camera=local:8766'), 8766);
  assert.equal(portaDaCamera('?camera=local:0'), null);
  assert.equal(portaDaCamera('?camera=local:99999'), null);
  assert.equal(portaDaCamera('?camera=local:abc'), null);
});
