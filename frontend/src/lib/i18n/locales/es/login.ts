import type { Translation } from '../../types';
import type en from '../en/login';

export default {
  tagline: 'Los personajes, los combates y las notas de tu mesa de D&D, en un solo lugar.',
  signIn: 'Entrar con Google',
  waiting: 'Esperando a Google…',
  opening: 'Abriendo tu grimorio…',
  noAccountNeeded: 'No hace falta crear otra cuenta.',
  popupBlocked: 'El navegador bloqueó la ventana de Google. Permitila y volvé a intentar.',
  catalogSources: 'Fuentes y licencias del catálogo'
} satisfies Translation<typeof en>;
