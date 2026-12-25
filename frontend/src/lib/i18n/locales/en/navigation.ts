import { formatNumber } from '../../format';
import { plural } from './plural';

export default {
  signInFailedTitle: 'Could not sign in',
  signInFailed: 'Your session could not be started.',
  opening: 'Opening the grimoire…',
  menu: 'Menu',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  account: 'Your account',
  myCampaigns: 'My campaigns',
  sources: 'Sources and licenses',
  signOut: 'Sign out',
  campaignSections: 'Campaign sections',
  home: 'Home',
  combat: 'Combat',
  characters: 'Characters',
  library: 'Library',
  notes: 'Notes',
  newNotes: (count: number) => plural(count, { one: 'one new note for you', other: `${formatNumber(count)} new notes for you` }),
  notFoundTitle: 'This page does not exist',
  notFound: 'The link may be misspelled, or the page may have been deleted.',
  forbiddenTitle: 'You do not have permission to enter',
  forbidden: 'Ask whoever runs the campaign to invite you.',
  brokenTitle: 'Something went wrong',
  broken: 'There was an unexpected error. Try reloading the page.',
  goToCampaigns: 'Go to my campaigns'
};
