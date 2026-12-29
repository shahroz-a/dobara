/** How to get a voice note out of WhatsApp, for the device in hand. */
export const howTo = (agent: string) =>
  /iPhone|iPad/.test(agent) ? 'In WhatsApp, hold the voice note, tap Forward, then the share button, then Save to Files.'
    : /Android/.test(agent) ? 'Add Dobara to your home screen. Then, in WhatsApp, share a voice note to it.'
    : 'On WhatsApp Web, open the menu on a voice note and download it.'
