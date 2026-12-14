'use client';

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AqHelpCircle, AqMenu01, AqSettings01 } from '@airqo/icons-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppSelector } from '@/core/redux/hooks';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useRouter, usePathname } from 'next/navigation';
import OrganizationPicker from '../features/org-picker/organization-picker';
import Image from 'next/image';
import Card from '../shared/card/CardWrapper';
import ReusableButton from '../shared/button/ReusableButton';
import { useLogout } from '@/core/hooks/useLogout';
import ReusableDialog from '@/components/shared/dialog/ReusableDialog';
import AppDropdown from './AppDropdown';
import { openFeedbackDialog } from '../features/feedback/feedback-dialog';
import { useSession } from 'next-auth/react';
import type { UserDetails } from '@/app/types/users';
import { useTheme } from "@/components/theme-provider";
import { vertexConfig } from '@/vertex.config';
import { profileSettingsUrl } from '@/core/urls';
import { trackEvent } from '@/lib/track';

interface TopbarProps {
  onMenuClick: () => void;
}

const LogoRaw = vertexConfig.org.logo;

const Topbar: React.FC<TopbarProps> = ({ onMenuClick }) => {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const currentUser = useAppSelector(state => state.user.userDetails);
  const logout = useLogout();
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  
  const isAdminMode = pathname?.startsWith('/admin');

  const user = currentUser || (session?.user as unknown as Partial<UserDetails> & { image?: string | null });

  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleDarkMode = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const handleLogoClick = useCallback(() => {
    router.push('/home');
  }, [router]);

  const handleSettingsClick = useCallback(() => {
    trackEvent('app_link_opened', { destination: 'nexus', source: 'profile_settings' });
    window.open(profileSettingsUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const LogoComponent = useCallback(
    ({ className = '', buttonProps = {} }) => (
      <Button
        onClick={handleLogoClick}
        variant="ghost"
        className={`inline-flex items-center justify-center p-0 m-0 ${className}`}
        {...buttonProps}
      >
        <Image
          src={LogoRaw}
          alt={`${vertexConfig.org.name} logo`}
          width={120}
          height={32}
          className="w-auto h-6"
          priority
        />
      </Button>
    ),
    [handleLogoClick]
  );

  // Get user initials for avatar fallback
  const getInitials = () => {
    if (!user) return 'U';
    const first = user.firstName || '';
    const last = user.lastName || '';
    return `${first.charAt(0) || ''}${last.charAt(0) || ''}`.toUpperCase();
  };

  // Format user name
  const getUserName = () => {
    if (!user) return 'User';
    return (
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.userName ||
      user.email ||
      'User'
    );
  };

  return (
    <header
      data-vertex-topbar
      className="fixed flex flex-col gap-2 px-1 md:px-2 py-1 top-[var(--vertex-ui-top-offset)] left-0 right-0 z-[999]"
    >
      <Card className={`w-full bg-white`} padding="py-1 px-4">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <button
              onClick={onMenuClick}
              aria-label="Open main menu"
              data-tour="app-menu"
              className="inline-flex items-center justify-center focus:outline-none min-h-[32px] hover:bg-blue-50 p-2 rounded-md transition-colors duration-200 dark:hover:bg-primary/10"
            >
              <span>
                <AqMenu01 className="text-foreground" />
              </span>
            </button>
            <LogoComponent
              className={`flex items-center justify-center text-gray-800`}
            />
            <span className="font-medium text-lg tracking-tight">{vertexConfig.org.name}</span>
            {isAdminMode && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary dark:bg-primary/20">
                Administrator
              </span>
            )}
          </div>

          <div className="flex items-center gap-x-1 ml-auto">
            <OrganizationPicker />

            <ReusableButton
              variant="text"
              onClick={handleSettingsClick}
              className="text-muted-foreground hover:text-foreground rounded-full p-2"
              title="Settings"
              aria-label="Settings"
              Icon={AqSettings01}
              iconClassName="!h-7 !w-7"
            />

            <ReusableButton
              variant="text"
              onClick={openFeedbackDialog}
              className="text-muted-foreground hover:text-foreground rounded-full p-2"
              title="Help & Feedback"
              aria-label="Help & Feedback"
              data-tour="help"
              Icon={AqHelpCircle}
              iconClassName="!h-7 !w-7"
            />

            <AppDropdown />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex items-center cursor-pointer hover:bg-transparent p-0 m-0"
                  title={`${vertexConfig.org.name} Account\n${getUserName()}`}
                  aria-label={`${vertexConfig.org.name} Account`}
                >
                  <Avatar className="h-10 w-10">
                    <AvatarImage
                      src={user?.profilePicture || ''}
                      alt={getUserName()}
                    />
                    <AvatarFallback className="bg-primary/10 text-primary hover:text-foreground">
                      {getInitials()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 px-2">
                <div className="flex items-center">
                  <Avatar className="h-10 w-10">
                    <AvatarImage
                      src={user?.profilePicture || ''}
                      alt={getUserName()}
                    />
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {getInitials()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col space-y-1 p-2">
                    <p className="text-sm font-medium leading-none">
                      {getUserName().length > 18
                        ? getUserName().slice(0, 18) + '...'
                        : getUserName()}
                    </p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {user?.email || user?.userName}
                    </p>
                  </div>
                </div>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onClick={toggleDarkMode}
                  className="flex items-center gap-2"
                >
                  {mounted && resolvedTheme === 'dark' ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                  {mounted && resolvedTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="flex items-center"
                  onClick={() => setShowLogoutConfirm(true)}
                >
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <ReusableDialog
              isOpen={showLogoutConfirm}
              onClose={() => setShowLogoutConfirm(false)}
              title="Sign out of your AirQo account?"
              size="md"
              primaryAction={{
                label: "Log out",
                onClick: () => {
                  setShowLogoutConfirm(false);
                  logout({ userInitiated: true });
                },
                className: "bg-red-600 hover:bg-red-700 border-red-600",
              }}
              secondaryAction={{
                label: "Cancel",
                onClick: () => setShowLogoutConfirm(false),
                variant: "outline",
              }}
            >
              <p className="text-gray-600 dark:text-gray-300 py-2">
                You&apos;ll be signed out of all AirQo apps on this device and will need to sign in again to continue.
              </p>
            </ReusableDialog>
          </div>
        </div>
      </Card>
    </header>
  );
};

export default Topbar;
