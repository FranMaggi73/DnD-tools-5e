import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/invitations';

export default {
  title: 'Convites',
  pending: (count) => `Convites: ${formatNumber(count)} sem resposta`,
  from: (name, campaign) => [`${name} convida você para `, { tag: 'campaign', text: campaign }],
  join: 'Entrar',
  decline: 'Recusar',
  none: 'Você não tem convites pendentes.',
  joinWithCode: 'Entrar com um código',
  codeLabel: 'Código ou link do convite',
  codeHint: 'Cole o que você recebeu de quem mestra a campanha.',
  joining: 'Entrando…',
  joinFailed: 'Não foi possível entrar na campanha',
  linkTitle: 'Você foi convidado para uma campanha',
  linkAs: (name) => ['Você vai entrar como ', { tag: 'name', text: name }, '.'],
  linkJoin: 'Entrar na campanha',
  linkSignIn: 'Entre com sua conta do Google para aceitar.',
  signIn: 'Entrar',
  linkFailed: 'Não foi possível aceitar o convite.',
  answered: 'Este convite já foi respondido.',
  alreadyMember: 'Você já faz parte desta campanha.',
  codeInvalid: 'Código de convite inválido.',
  linkExpired: 'O link está desativado ou expirou.',
  linkUsedUp: 'O link atingiu o limite de usos.'
} satisfies Translation<typeof en>;
