import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/dashboard';
import { plural } from './plural';

export default {
  create: 'Criar campanha',
  loading: 'Carregando suas campanhas…',
  invitedTitle: 'Você foi convidado para uma aventura',
  invited: (count) => plural(count, { one: 'Você tem um convite sem resposta.', other: `Você tem ${formatNumber(count)} convites sem resposta.` }),
  emptyTitle: 'Você ainda não tem campanhas',
  empty: 'Crie uma para mestrar ou entre na do seu grupo com o código que você recebeu.',
  seeInvitation: 'Ver convite',
  runByYou: 'Você é quem mestra',
  runBy: (name) => `Mestrada por ${name}`,
  theDm: 'DM',
  fighting: 'Há um combate em andamento',
  players: (count) => plural(count, { one: `${formatNumber(count)} jogador`, other: `${formatNumber(count)} jogadores` }),
  noPlayers: 'Ainda sem jogadores',
  name: 'Nome',
  namePlaceholder: 'A Mina Perdida de Phandelver',
  nameHint: 'Entre 3 e 100 caracteres. É você quem vai mestrar.',
  submit: 'Criar',
  creating: 'Criando…',
  nameEmpty: 'O nome não pode ficar vazio',
  nameShort: 'O nome precisa ter pelo menos 3 caracteres',
  nameLong: 'O nome não pode ter mais de 100 caracteres',
  nameCharacters: 'O nome contém caracteres não permitidos',
  limit: 'Você pode ter até 3 campanhas como DM.'
} satisfies Translation<typeof en>;
