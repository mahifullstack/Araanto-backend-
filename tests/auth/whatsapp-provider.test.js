const whatsappProvider = require('../../services/sms/whatsapp.provider');
const { env } = require('../../config/env');

describe('OpenWA-OTP WhatsApp provider (send-otp & verify-otp)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('formatPhoneForOpenWa converts +91XXXXXXXXXX to 91XXXXXXXXXX', () => {
    expect(whatsappProvider.formatPhoneForOpenWa('+919876543210')).toBe('919876543210');
  });

  test('sendOtp calls POST /api/v1/apps/:app/send-otp with x-api-key and phone', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        app: env.WA_OTP_APP_SLUG,
        message: 'OTP sent to +919876543210 on WhatsApp.',
        expiresIn: 300,
        messageId: '3EB0A1B2C3D4',
      }),
    });

    const result = await whatsappProvider.sendOtp({ mobile: '+919876543210', purpose: 'LOGIN' });

    expect(global.fetch).toHaveBeenCalledWith(
      `${env.WA_OTP_BASE_URL}/api/v1/apps/${env.WA_OTP_APP_SLUG}/send-otp`,
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.WA_OTP_API_KEY,
        },
        body: JSON.stringify({ phone: '919876543210' }),
      })
    );
    expect(result).toEqual({
      sent: true,
      provider: 'whatsapp',
      expiresIn: 300,
      messageId: '3EB0A1B2C3D4',
    });
  });

  test('verifyOtp calls POST /api/v1/apps/:app/verify-otp and handles success, invalid, and expired', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        app: env.WA_OTP_APP_SLUG,
        verified: true,
        message: 'OTP verified successfully.',
      }),
    });

    const okResult = await whatsappProvider.verifyOtp({
      mobile: '+919876543210',
      otp: '123456',
      purpose: 'LOGIN',
    });
    expect(okResult).toEqual({ verified: true, provider: 'whatsapp' });
    expect(global.fetch).toHaveBeenCalledWith(
      `${env.WA_OTP_BASE_URL}/api/v1/apps/${env.WA_OTP_APP_SLUG}/verify-otp`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ phone: '919876543210', otp: '123456' }),
      })
    );

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ ok: false, message: 'Invalid OTP' }),
    });
    await expect(
      whatsappProvider.verifyOtp({ mobile: '+919876543210', otp: '000000', purpose: 'LOGIN' })
    ).rejects.toMatchObject({ statusCode: 401, code: 'OTP_INVALID' });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ ok: false, message: 'OTP expired' }),
    });
    await expect(
      whatsappProvider.verifyOtp({ mobile: '+919876543210', otp: '123456', purpose: 'LOGIN' })
    ).rejects.toMatchObject({ statusCode: 401, code: 'OTP_EXPIRED' });
  });
});
