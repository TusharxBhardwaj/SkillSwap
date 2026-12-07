import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import * as client from 'openid-client';
import type { AppEnv } from '../../config/env.js';
import { AppError, ForbiddenError } from '../../middleware/errorHandler.js';
import type { AuthService } from './auth.service.js';

const REFRESH_COOKIE_NAME = 'skillswap_refresh';
const REFRESH_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_COOKIE_NAME = 'skillswap_oauth_state';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  nonce: string;
  exp: number;
}

function signOAuthStateCookie(payload: OAuthStatePayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOAuthStateCookie(raw: string | undefined, secret: string): OAuthStatePayload | null {
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<OAuthStatePayload>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      nonce: parsed.nonce,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly env: AppEnv,
  ) {}

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production' || this.env.COOKIE_SAME_SITE === 'none',
      sameSite: this.env.COOKIE_SAME_SITE,
      path: '/api/v1/auth',
      maxAge: REFRESH_MAX_AGE_MS,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production' || this.env.COOKIE_SAME_SITE === 'none',
      sameSite: this.env.COOKIE_SAME_SITE,
      path: '/api/v1/auth',
    });
  }

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.register(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.login(req.body);
      this.setRefreshCookie(res, result.refreshToken);
      res.status(200).json({ accessToken: result.accessToken, user: result.user });
    } catch (err) {
      next(err);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const result = await this.service.refresh(token);
      this.setRefreshCookie(res, result.refreshToken);
      res.status(200).json({ accessToken: result.accessToken, user: result.user });
    } catch (err) {
      this.clearRefreshCookie(res);
      next(err);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await this.service.logout(token);
      this.clearRefreshCookie(res);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.verifyEmail(req.body.token);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  resendVerification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.resendVerification(req.body.email);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.forgotPassword(req.body.email);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.resetPassword(req.body.token, req.body.newPassword);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.service.getMe(req.user!.id);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  };

  listSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const sessions = await this.service.listSessions(req.user!.id);
      res.status(200).json({ sessions });
    } catch (err) {
      next(err);
    }
  };

  revokeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.revokeSession(req.user!.id, String(req.params.id));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  private clearOAuthStateCookie(res: Response): void {
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth/google',
    });
  }

  private redirectOAuthError(res: Response, errorCode: string): void {
    this.clearOAuthStateCookie(res);
    const appUrl = this.env.APP_URL.replace(/\/+$/, '');
    res.redirect(`${appUrl}/login?oauth_error=${encodeURIComponent(errorCode)}`);
  }

  private async getGoogleOidcConfig(): Promise<client.Configuration> {
    if (!this.env.GOOGLE_CLIENT_ID || !this.env.GOOGLE_CLIENT_SECRET || !this.env.GOOGLE_REDIRECT_URI) {
      throw new AppError(503, 'OIDC_NOT_CONFIGURED', 'Google sign-in is not configured on this server');
    }
    return client.discovery(
      new URL('https://accounts.google.com'),
      this.env.GOOGLE_CLIENT_ID,
      this.env.GOOGLE_CLIENT_SECRET,
    );
  }

  googleStart = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const config = await this.getGoogleOidcConfig();
      const state = client.randomState();
      const codeVerifier = client.randomPKCECodeVerifier();
      const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
      const nonce = client.randomNonce();

      const signedState = signOAuthStateCookie(
        {
          state,
          codeVerifier,
          nonce,
          exp: Date.now() + OAUTH_STATE_TTL_MS,
        },
        this.env.JWT_ACCESS_SECRET,
      );

      res.cookie(OAUTH_STATE_COOKIE_NAME, signedState, {
        httpOnly: true,
        secure: this.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api/v1/auth/google',
        maxAge: OAUTH_STATE_TTL_MS,
      });

      const redirectTo = client.buildAuthorizationUrl(config, {
        redirect_uri: this.env.GOOGLE_REDIRECT_URI!,
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      res.redirect(redirectTo.href);
    } catch (err) {
      next(err);
    }
  };

  googleCallback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const config = await this.getGoogleOidcConfig();

      if (typeof req.query.error === 'string' && req.query.error.length > 0) {
        const code = req.query.error === 'access_denied' ? 'cancelled' : 'oauth_failed';
        this.redirectOAuthError(res, code);
        return;
      }

      const rawStateCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as string | undefined;
      const oauthState = verifyOAuthStateCookie(rawStateCookie, this.env.JWT_ACCESS_SECRET);
      this.clearOAuthStateCookie(res);

      if (!oauthState) {
        this.redirectOAuthError(res, 'invalid_state');
        return;
      }

      const callbackUrl = new URL(this.env.GOOGLE_REDIRECT_URI!);
      const rawQueryIndex = req.originalUrl.indexOf('?');
      if (rawQueryIndex !== -1) {
        callbackUrl.search = req.originalUrl.slice(rawQueryIndex);
      }

      const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
        pkceCodeVerifier: oauthState.codeVerifier,
        expectedState: oauthState.state,
        expectedNonce: oauthState.nonce,
      });

      const idClaims = tokens.claims();
      if (!idClaims?.sub) {
        this.redirectOAuthError(res, 'oauth_failed');
        return;
      }

      let email = typeof idClaims.email === 'string' ? idClaims.email : undefined;
      let emailVerified = idClaims.email_verified === true;
      let displayName = typeof idClaims.name === 'string' ? idClaims.name : undefined;
      let avatarUrl = typeof idClaims.picture === 'string' ? idClaims.picture : undefined;

      if ((!email || !displayName) && tokens.access_token) {
        const userInfo = await client.fetchUserInfo(config, tokens.access_token, idClaims.sub);
        email ??= typeof userInfo.email === 'string' ? userInfo.email : undefined;
        if (!emailVerified && userInfo.email_verified === true) {
          emailVerified = true;
        }
        displayName ??= typeof userInfo.name === 'string' ? userInfo.name : undefined;
        avatarUrl ??= typeof userInfo.picture === 'string' ? userInfo.picture : undefined;
      }

      if (!email) {
        this.redirectOAuthError(res, 'email_missing');
        return;
      }
      if (!emailVerified) {
        this.redirectOAuthError(res, 'email_unverified');
        return;
      }

      const result = await this.service.loginWithGoogle({
        subject: idClaims.sub,
        email,
        emailVerified: true,
        displayName: displayName ?? email.split('@')[0] ?? 'SkillSwap Student',
        avatarUrl: avatarUrl ?? null,
      });

      this.setRefreshCookie(res, result.refreshToken);
      const appUrl = this.env.APP_URL.replace(/\/+$/, '');
      const nextPath = result.user.profileCompletion < 50 ? '/app/onboarding' : '/app/discover';
      res.redirect(`${appUrl}${nextPath}`);
    } catch (err) {
      if (err instanceof AppError && err.code === 'OIDC_NOT_CONFIGURED') {
        next(err);
        return;
      }
      if (err instanceof ForbiddenError) {
        this.redirectOAuthError(res, 'account_suspended');
        return;
      }
      this.redirectOAuthError(res, 'oauth_failed');
    }
  };
}
