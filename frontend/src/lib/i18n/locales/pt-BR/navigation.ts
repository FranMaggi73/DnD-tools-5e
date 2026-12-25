import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/navigation';
import { plural } from './plural';

export default {
  signInFailedTitle: 'Não foi possível entrar',
  signInFailed: 'Não foi possível iniciar a sessão.',
  opening: 'Abrindo o grimório…',
  menu: 'Menu',
  openMenu: 'Abrir menu',
  closeMenu: 'Fechar menu',
  account: 'Sua conta',
  myCampaigns: 'Minhas campanhas',
  sources: 'Fontes e licenças',
  signOut: 'Sair',
  campaignSections: 'Seções da campanha',
  home: 'Início',
  combat: 'Combate',
  characters: 'Personagens',
  library: 'Biblioteca',
  notes: 'Notas',
  newNotes: (count) => plural(count, { one: 'uma nota nova para você', other: `${formatNumber(count)} notas novas para você` }),
  notFoundTitle: 'Esta página não existe',
  notFound: 'O link pode estar errado ou a página pode ter sido apagada.',
  forbiddenTitle: 'Você não tem permissão para entrar',
  forbidden: 'Peça um convite a quem mestra a campanha.',
  brokenTitle: 'Algo deu errado',
  broken: 'Ocorreu um erro inesperado. Tente recarregar a página.',
  goToCampaigns: 'Ir para minhas campanhas'
} satisfies Translation<typeof en>;
