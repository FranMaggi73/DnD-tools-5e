import type { Translation } from '../../types';
import type en from '../en/common';

export default {
  appName: 'Grimorio de Aventuras',
  close: 'Cerrar',
  cancel: 'Cancelar',
  retry: 'Reintentar',
  reload: 'Recargar',
  loading: 'Cargando',
  user: 'Usuario',
  language: 'Idioma',
  languageFailed: 'No se pudo cargar el idioma. Revisá tu conexión y volvé a intentar.'
} satisfies Translation<typeof en>;
