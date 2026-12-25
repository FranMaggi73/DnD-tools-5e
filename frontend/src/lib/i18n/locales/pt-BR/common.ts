import type { Translation } from '../../types';
import type en from '../en/common';

export default {
  appName: 'Grimório de Aventuras',
  close: 'Fechar',
  cancel: 'Cancelar',
  retry: 'Tentar de novo',
  reload: 'Recarregar',
  loading: 'Carregando',
  user: 'Usuário',
  language: 'Idioma',
  languageFailed: 'Não foi possível carregar o idioma. Verifique sua conexão e tente de novo.'
} satisfies Translation<typeof en>;
