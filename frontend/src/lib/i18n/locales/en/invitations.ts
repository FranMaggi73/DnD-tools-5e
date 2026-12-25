import { formatNumber } from '../../format';
import type { Part } from '../../types';

export default {
  title: 'Invitations',
  pending: (count: number) => `Invitations: ${formatNumber(count)} unanswered`,
  from: (name: string, campaign: string): Part[] => [`${name} invites you to `, { tag: 'campaign', text: campaign }],
  join: 'Join',
  decline: 'Decline',
  none: 'You have no pending invitations.',
  joinWithCode: 'Join with a code',
  codeLabel: 'Invitation code or link',
  codeHint: 'Paste what the person running the campaign gave you.',
  joining: 'Joining…',
  joinFailed: 'Could not join the campaign',
  linkTitle: 'You have been invited to a campaign',
  linkAs: (name: string): Part[] => ['You will join as ', { tag: 'name', text: name }, '.'],
  linkJoin: 'Join the campaign',
  linkSignIn: 'Sign in with your Google account to accept.',
  signIn: 'Sign in',
  linkFailed: 'The invitation could not be accepted.',
  answered: 'This invitation has already been answered.',
  alreadyMember: 'You are already a member of this campaign.',
  codeInvalid: 'That invitation code is not valid.',
  linkExpired: 'The link is disabled or has expired.',
  linkUsedUp: 'The link has reached its maximum number of uses.'
};
