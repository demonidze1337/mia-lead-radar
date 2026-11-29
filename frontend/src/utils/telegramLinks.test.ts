import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildMessageLink,
  buildProfileLink,
  cleanUsername,
  copyAuthorIdentifier,
  normalizeChannelPathID,
  openTelegramTarget,
} from './telegramLinks';

const originalLocation = window.location.href;

function stubClipboard(writeText: ((value: string) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  stubClipboard(undefined);
  if (window.location.href !== originalLocation) {
    window.history.replaceState(null, '', originalLocation);
  }
});

beforeEach(() => {
  stubClipboard(undefined);
});

describe('telegramLinks message links', () => {
  it('prefers the persisted msg_link over derived links', () => {
    expect(
      buildMessageLink({
        msg_link: '  https://t.me/chat/5  ',
        chat_username: 'DevChat',
        msg_id: 12,
        tg_chat_id: -100999,
      }),
    ).toBe('https://t.me/chat/5');
  });

  it('strips the -100 supergroup prefix for private deep links', () => {
    expect(normalizeChannelPathID(-1001234567890)).toBe('1234567890');
    expect(normalizeChannelPathID(-100123)).toBe('123');
    expect(normalizeChannelPathID(123456)).toBe('123456');
    expect(normalizeChannelPathID(0)).toBe('');
    expect(normalizeChannelPathID(undefined)).toBe('');
    // A channel id that merely starts with 100 but is not a -100 supergroup id
    // must be preserved intact.
    expect(normalizeChannelPathID(-100)).toBe('100');
    expect(normalizeChannelPathID(-42)).toBe('42');
    expect(buildMessageLink({ tg_chat_id: -1001234567890, msg_id: 7 })).toBe('https://t.me/c/1234567890/7');
  });

  it('uses @username before the private channel path and rejects zero ids', () => {
    expect(buildMessageLink({ chat_username: '@DevChat', msg_id: 12 })).toBe('https://t.me/DevChat/12');
    expect(buildMessageLink({ chat_username: '   ', tg_chat_id: -10055, msg_id: 3 })).toBe('https://t.me/c/55/3');
    expect(buildMessageLink({ msg_id: 0 })).toBeNull();
    expect(buildMessageLink({ msg_id: -4 })).toBeNull();
    expect(buildMessageLink({})).toBeNull();
  });
});

describe('telegramLinks profile links and identifiers', () => {
  it('normalizes handles and falls back to @id', () => {
    expect(cleanUsername('  @@Name ')).toBe('Name');
    expect(cleanUsername(undefined)).toBe('');
    expect(buildProfileLink({ author_username: '@buyer' })).toBe('https://t.me/buyer');
    expect(buildProfileLink({ author_username: '  ', author_id: 42 })).toBe('https://t.me/@id42');
    expect(buildProfileLink({ author_id: 42.9 })).toBe('https://t.me/@id42');
    expect(buildProfileLink({})).toBeNull();
    expect(buildProfileLink({ author_id: 0 })).toBeNull();
  });

  it('copies @handle through the async clipboard API', async () => {
    const writeText = vi.fn(async () => undefined);
    stubClipboard(writeText);
    await expect(copyAuthorIdentifier({ author_username: '@buyer', author_id: 42 })).resolves.toBe('@buyer');
    expect(writeText).toHaveBeenCalledWith('@buyer');
  });

  it('falls back to the numeric id and then to execCommand', async () => {
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    await expect(copyAuthorIdentifier({ author_id: 42 })).resolves.toBe('42');
    expect(execCommand).toHaveBeenCalledWith('copy');
  });

  it('returns null when no identifier or clipboard exists', async () => {
    Object.defineProperty(document, 'execCommand', {
      value: () => {
        throw new Error('not available');
      },
      configurable: true,
    });
    await expect(copyAuthorIdentifier({})).resolves.toBeNull();
    await expect(copyAuthorIdentifier({ author_username: '@buyer' })).resolves.toBeNull();
  });
});

describe('telegramLinks opening targets', () => {
  it('opens a hardened new tab without mutating window.location', () => {
    const fakeWindow = { closed: false } as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(fakeWindow);
    const before = window.location.href;

    expect(openTelegramTarget('  https://t.me/buyer/5  ')).toBe(true);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://t.me/buyer/5', '_blank', 'noopener,noreferrer');
    expect(window.location.href).toBe(before);
  });

  it('reports popup blockers and empty urls as failures', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(openTelegramTarget('https://t.me/buyer')).toBe(false);
    expect(open).toHaveBeenCalledWith('https://t.me/buyer', '_blank', 'noopener,noreferrer');

    open.mockClear();
    expect(openTelegramTarget('')).toBe(false);
    expect(openTelegramTarget('   ')).toBe(false);
    expect(openTelegramTarget(null)).toBe(false);
    expect(openTelegramTarget(undefined)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('survives window.open throwing (and never touches location)', () => {
    vi.spyOn(window, 'open').mockImplementation(() => {
      throw new Error('blocked');
    });
    const before = window.location.href;
    expect(openTelegramTarget('tg://resolve?domain=buyer')).toBe(false);
    expect(window.location.href).toBe(before);
  });
});
