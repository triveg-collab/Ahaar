import type { ReactNode } from 'react';
import { ArrowLeft, Loader2, Lock, ShieldAlert } from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import type { UserRole } from '../../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from '../AuthModal.tsx';

interface AccessGuardProps {
  allowedRoles: UserRole[];
  portalTitle: string;
  onGoHome: () => void;
  onGoToRoleHome?: (role: UserRole) => void;
  children: ReactNode;
}

export function AccessGuard({
  allowedRoles,
  portalTitle,
  onGoHome,
  onGoToRoleHome,
  children,
}: AccessGuardProps) {
  const { user, authReady, roleResolved, role, signingIn, authError, signIn, signOutUser } =
    useStore();

  if (!authReady || (user && !roleResolved)) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <Loader2 className="w-8 h-8 text-[#134A28] dark:text-[#6BD496] animate-spin mb-3" />
        <p className="text-sm font-medium text-[#4B6152] dark:text-[#99BBA6]">
          Verifying your account access...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[72vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-2xl p-7 text-center space-y-5">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#E8F1EA] dark:bg-[#193022] text-[#134A28] dark:text-[#6BD496] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Sign in to access {portalTitle}
            </h1>
            <p className="text-sm text-[#5B7262] dark:text-[#99BBA6]">
              Use your verified Google account. Access is verified on the server based on your assigned role.
            </p>
          </div>
          <AuthErrorAlert error={authError} />
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signIn()}
              className="w-full h-11 px-4 rounded-lg bg-[#134A28] hover:bg-[#0E381E] dark:bg-[#1D6F41] dark:hover:bg-[#175B35] text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center">
                <GoogleMark className="w-3.5 h-3.5" />
              </span>
              <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="w-full h-10 px-4 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#4B6152] dark:text-[#99BBA6] hover:text-[#132218] dark:hover:text-[#ECF5EF] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Storefront</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(role)) {
    return (
      <UnauthorizedView
        portalTitle={portalTitle}
        currentRole={role}
        email={user.email || ''}
        onGoHome={onGoHome}
        onGoToRoleHome={onGoToRoleHome}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  return <>{children}</>;
}

export function UnauthorizedView({
  portalTitle,
  currentRole,
  email,
  onGoHome,
  onGoToRoleHome,
  onSignOut,
}: {
  portalTitle: string;
  currentRole: UserRole;
  email: string;
  onGoHome: () => void;
  onGoToRoleHome?: (role: UserRole) => void;
  onSignOut?: () => void;
}) {
  const roleName =
    currentRole === 'ADMIN'
      ? 'Admin'
      : currentRole === 'DELIVERY_PARTNER'
        ? 'Delivery Partner'
        : 'Customer';

  return (
    <div className="min-h-[72vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-[#141E17] border border-[#FECACA] dark:border-[#7F1D1D] rounded-2xl p-7 text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] text-[#B42318] dark:text-[#F87171] flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-[#132218] dark:text-[#ECF5EF]">
            Access Restricted
          </h1>
          <p className="text-sm text-[#5B7262] dark:text-[#99BBA6] leading-relaxed">
            Your account ({email || 'signed-in user'}) is verified as a{' '}
            <strong className="text-[#132218] dark:text-[#ECF5EF]">{roleName}</strong> and does not
            have permission to open {portalTitle}.
          </p>
        </div>
        <div className="space-y-2.5">
          {onGoToRoleHome && (
            <button
              type="button"
              onClick={() => onGoToRoleHome(currentRole)}
              className="w-full h-11 px-4 rounded-lg bg-[#134A28] hover:bg-[#0E381E] dark:bg-[#1D6F41] dark:hover:bg-[#175B35] text-white text-sm font-semibold cursor-pointer"
            >
              Go to {roleName} Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={onGoHome}
            className="w-full h-10 px-4 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#4B6152] dark:text-[#99BBA6] hover:text-[#132218] dark:hover:text-[#ECF5EF] cursor-pointer"
          >
            Back to Storefront
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full py-2 text-xs font-semibold text-[#B42318] dark:text-[#F87171] hover:underline cursor-pointer"
            >
              Sign in with a different account
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
