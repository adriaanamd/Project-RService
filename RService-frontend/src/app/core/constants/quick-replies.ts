import { QuickReplyOption } from '../models/chat.model';

/** Exact 5 quick-reply presets from Capstone Figure 11 */
export const RSERVICE_QUICK_REPLIES: QuickReplyOption[] = [
  {
    id: 'not-riding',
    emoji: '🙅',
    label: 'I will not be riding today.',
    template: '🙅 I will not be riding today.',
    marksAbsent: true,
  },
  {
    id: 'eta',
    emoji: '⌚',
    label: 'ETA?',
    template: '⌚ ETA?',
  },
  {
    id: 'whereabouts',
    emoji: '',
    label: 'Service whereabouts?',
    template: 'Service whereabouts?',
  },
  {
    id: 'pickup-spot',
    emoji: '📍',
    label: 'Please pick me up at _.',
    template: '📍 Please pick me up at _.',
    requiresSpotInput: true,
  },
  {
    id: 'deliver-belongings',
    emoji: '📦',
    label: 'Please deliver my belongings to my house.',
    template: '📦 Please deliver my belongings to my house.',
  },
];
