import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/invitations';

export default {
  title: 'Invitaciones',
  pending: (count) => `Invitaciones: ${formatNumber(count)} sin responder`,
  from: (name, campaign) => [`${name} te invita a `, { tag: 'campaign', text: campaign }],
  join: 'Unirme',
  decline: 'Rechazar',
  none: 'No tenés invitaciones pendientes.',
  joinWithCode: 'Unirme con un código',
  codeLabel: 'Código o enlace de invitación',
  codeHint: 'Pegá lo que te pasó quien dirige la campaña.',
  joining: 'Uniéndote…',
  joinFailed: 'Error al unirse a la campaña',
  linkTitle: 'Te invitaron a una campaña',
  linkAs: (name) => ['Vas a entrar como ', { tag: 'name', text: name }, '.'],
  linkJoin: 'Unirme a la campaña',
  linkSignIn: 'Entrá con tu cuenta de Google para aceptarla.',
  signIn: 'Entrar',
  linkFailed: 'No se pudo aceptar la invitación.',
  answered: 'Esta invitación ya fue respondida.',
  alreadyMember: 'Ya sos miembro de esta campaña.',
  codeInvalid: 'Código de invitación no válido.',
  linkExpired: 'El link está desactivado o venció.',
  linkUsedUp: 'El link alcanzó su máximo de usos.'
} satisfies Translation<typeof en>;
