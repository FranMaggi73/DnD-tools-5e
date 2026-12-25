import type { Translation } from '../../types';
import type en from '../en/errors';

export default {
  signIn: 'Entre na sua conta para continuar.',
  missing: 'O registro não existe ou foi excluído.',
  ownerOnly: 'Só o dono ou o DM podem editar.',
  permission: 'Você não tem permissão para fazer isso.',
  network: 'Não foi possível conectar. Verifique sua internet e tente de novo.',
  unknown: 'Ocorreu um erro inesperado.'
} satisfies Translation<typeof en>;
