import { formatNumber } from '../../format';
import { plural } from './plural';

export default {
  create: 'Create campaign',
  loading: 'Loading your campaigns…',
  invitedTitle: 'You have been invited to an adventure',
  invited: (count: number) => plural(count, { one: 'You have an unanswered invitation.', other: `You have ${formatNumber(count)} unanswered invitations.` }),
  emptyTitle: 'You have no campaigns yet',
  empty: 'Create one to run it yourself, or join your group with the code they gave you.',
  seeInvitation: 'View invitation',
  runByYou: 'You run it',
  runBy: (name: string) => `Run by ${name}`,
  theDm: 'the DM',
  fighting: 'Combat in progress',
  players: (count: number) => plural(count, { one: `${formatNumber(count)} player`, other: `${formatNumber(count)} players` }),
  noPlayers: 'No players yet',
  name: 'Name',
  namePlaceholder: 'Lost Mine of Phandelver',
  nameHint: 'Between 3 and 100 characters. You will be the one running it.',
  submit: 'Create',
  creating: 'Creating…',
  nameEmpty: 'The name cannot be empty',
  nameShort: 'The name must have at least 3 characters',
  nameLong: 'The name cannot have more than 100 characters',
  nameCharacters: 'The name contains characters that are not allowed',
  limit: 'You can have up to 3 campaigns as DM.'
};
