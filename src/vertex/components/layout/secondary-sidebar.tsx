'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROUTE_LINKS } from '@/core/routes';
import Card from '../shared/card/CardWrapper';
import { useWorkspaceNavSections, WorkspaceNavList } from './workspace-nav';
import { useDetectedPlatform } from '@/core/hooks/useDetectedPlatform';

interface SecondarySidebarProps {
  isCollapsed: boolean;
  toggleSidebar: () => void;
  activeModule: string;
  onNavigate?: () => void;
}

const styles = {
  scrollbar: 'scrollbar-thumb-gray-300 scrollbar-track-gray-100',
};

const SecondarySidebar: React.FC<SecondarySidebarProps> = ({
  isCollapsed,
  toggleSidebar,
  activeModule,
  onNavigate,
}) => {
  const sections = useWorkspaceNavSections(activeModule);
  const { isElectron } = useDetectedPlatform();

  return (
    <aside
      data-vertex-secondary-sidebar
      className="hidden lg:block fixed left-0 top-[calc(55px+var(--vertex-ui-top-offset))] z-50 text-sidebar-text transition-all duration-300 ease-in-out p-1"
    >
      <div
        data-vertex-secondary-sidebar-container
        className={`transition-all duration-300 ease-in-out relative z-50 p-1
          ${isCollapsed ? 'w-[75px]' : 'w-[256px]'} h-[calc(100vh-55px-var(--vertex-ui-top-offset))]`}
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          className={`absolute flex rounded-full top-4 -right-[6px] z-50 shadow-lg justify-center items-center border w-6 h-6 bg-white dark:bg-zinc-950 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:shadow-xl transition-all duration-200`}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4 text-gray-700 dark:text-gray-200" />
          ) : (
            <ChevronLeft className="h-4 w-4 text-gray-700 dark:text-gray-200" />
          )}
        </Button>
        <Card
          className="h-full relative overflow-hidden"
          padding={isCollapsed ? 'p-2' : 'p-3'}
          overflow
          overflowType="auto"
          contentClassName={`flex flex-col h-full overflow-x-hidden scrollbar-thin ${styles.scrollbar}`}
        >
          <WorkspaceNavList
            sections={sections}
            isCollapsed={isCollapsed}
            onItemClick={
              activeModule === 'devices' && onNavigate
                ? () => onNavigate()
                : undefined
            }
          />

          {!isCollapsed && activeModule !== 'admin' && !isElectron && (
            <div className="mt-auto px-1 pb-2 pt-4">
              <Link
                href={ROUTE_LINKS.DOWNLOAD}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full rounded-md border border-border bg-primary px-4 py-2 text-sm font-medium text-white transition-all hover:bg-primary/80 hover:border-foreground/20 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                <span className="truncate">Get Desktop app</span>
              </Link>
            </div>
          )}
        </Card>
      </div>
    </aside >
  );
};

export default SecondarySidebar;
