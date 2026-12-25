import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/dashboard';
import { plural } from './plural';

export default {
  create: 'Crear campaña',
  loading: 'Cargando tus campañas…',
  invitedTitle: 'Te invitaron a una aventura',
  invited: (count) => plural(count, { one: 'Tenés una invitación sin responder.', other: `Tenés ${formatNumber(count)} invitaciones sin responder.` }),
  emptyTitle: 'Todavía no tenés campañas',
  empty: 'Creá una para dirigirla, o sumate a la de tu grupo con el código que te pasaron.',
  seeInvitation: 'Ver invitación',
  runByYou: 'La dirigís vos',
  runBy: (name) => `Dirige ${name}`,
  theDm: 'el DM',
  fighting: 'Hay un combate en curso',
  players: (count) => plural(count, { one: `${formatNumber(count)} jugador`, other: `${formatNumber(count)} jugadores` }),
  noPlayers: 'Sin jugadores todavía',
  name: 'Nombre',
  namePlaceholder: 'La mina perdida de Phandelver',
  nameHint: 'Entre 3 y 100 caracteres. Vas a ser quien la dirige.',
  submit: 'Crear',
  creating: 'Creando…',
  nameEmpty: 'El nombre no puede estar vacío',
  nameShort: 'El nombre debe tener al menos 3 caracteres',
  nameLong: 'El nombre no puede tener más de 100 caracteres',
  nameCharacters: 'El nombre contiene caracteres no permitidos',
  limit: 'Podés tener hasta 3 campañas como DM.'
} satisfies Translation<typeof en>;
