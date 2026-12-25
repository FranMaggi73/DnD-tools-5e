import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/navigation';
import { plural } from './plural';

export default {
  signInFailedTitle: 'No se pudo entrar',
  signInFailed: 'No se pudo iniciar la sesión.',
  opening: 'Abriendo el grimorio…',
  menu: 'Menú',
  openMenu: 'Abrir menú',
  closeMenu: 'Cerrar menú',
  account: 'Tu cuenta',
  myCampaigns: 'Mis campañas',
  sources: 'Fuentes y licencias',
  signOut: 'Cerrar sesión',
  campaignSections: 'Secciones de la campaña',
  home: 'Inicio',
  combat: 'Combate',
  characters: 'Personajes',
  library: 'Biblioteca',
  notes: 'Notas',
  newNotes: (count) => plural(count, { one: 'una nota nueva para vos', other: `${formatNumber(count)} notas nuevas para vos` }),
  notFoundTitle: 'Esta página no existe',
  notFound: 'Puede que el enlace esté mal escrito o que la hayan borrado.',
  forbiddenTitle: 'No tenés permiso para entrar',
  forbidden: 'Pedile a quien dirige la campaña que te invite.',
  brokenTitle: 'Algo salió mal',
  broken: 'Hubo un error inesperado. Probá recargar la página.',
  goToCampaigns: 'Ir a mis campañas'
} satisfies Translation<typeof en>;
