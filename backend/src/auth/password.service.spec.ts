import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();
  const password = 'ExamplePassword2026!';

  it('hashes a password without storing plaintext', async () => {
    const result = await service.hashPassword(password);

    expect(result).not.toBe(password);
    expect(result).toHaveLength(60);
  });

  it('verifies the correct password', async () => {
    const result = await service.hashPassword(password);

    await expect(
      service.verifyPassword(password, result),
    ).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const result = await service.hashPassword(password);

    await expect(
      service.verifyPassword('WrongPassword', result),
    ).resolves.toBe(false);
  });

  it('generates different hashes for identical passwords', async () => {
    const first = await service.hashPassword(password);
    const second = await service.hashPassword(password);

    expect(first).not.toBe(second);
  });

  it('rejects passwords that are too short', async () => {
    await expect(
      service.hashPassword('short'),
    ).rejects.toThrow();
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', async () => {
    await expect(
      service.hashPassword('a'.repeat(73)),
    ).rejects.toThrow();
  });
});