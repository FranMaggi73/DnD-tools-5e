import type { Translation } from '../../types';
import type en from '../en/login';

export default {
  tagline: 'Os personagens, os combates e as notas da sua mesa de D&D, em um só lugar.',
  signIn: 'Entrar com o Google',
  waiting: 'Aguardando o Google…',
  opening: 'Abrindo seu grimório…',
  noAccountNeeded: 'Não é preciso criar outra conta.',
  popupBlocked: 'O navegador bloqueou a janela do Google. Permita a janela e tente de novo.',
  catalogSources: 'Fontes e licenças do catálogo'
} satisfies Translation<typeof en>;
