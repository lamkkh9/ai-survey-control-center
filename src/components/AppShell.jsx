import React, { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { toggleDemoTheme, useMockStore } from '../data/mockStore';
import { ROUTE_GROUPS } from '../routes';

export default function AppShell({ activeTab, children }) {
  const darkMode = useMockStore().settings.theme === 'dark';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const closeButton = useRef(null);
  const menuTrigger = useRef(null);
  const mainContent = useRef(null);
  const drawer = useRef(null);
  const restoreFocus = useRef(null);

  useEffect(() => {
    if (isMobileMenuOpen) {
      closeButton.current?.focus();
    } else {
      restoreFocus.current?.focus();
      restoreFocus.current = null;
    }
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = (event) => {
      if (event.matches) setIsMobileMenuOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function openMobileMenu(event) {
    menuTrigger.current = event.currentTarget;
    setIsMobileMenuOpen(true);
  }

  function closeMobileMenu(focus = menuTrigger.current) {
    restoreFocus.current = focus;
    setIsMobileMenuOpen(false);
  }

  function handleDrawerKeys(event) {
    if (!isMobileMenuOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMobileMenu();
    }
    if (event.key === 'Tab') {
      const first = closeButton.current;
      const last = drawer.current.querySelector('nav section:last-child a:last-child');
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebar-collapsed') === 'true'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('sidebar-collapsed', String(sidebarCollapsed)); } catch { /* Storage may be disabled. */ }
  }, [sidebarCollapsed]);

  return (
    <div className={`survey-shell h-screen h-[100dvh] ${darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'} flex flex-col md:flex-row font-sans`} data-theme={darkMode ? 'dark' : 'light'}
>
      {/* Overlay cho Mobile Menu */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          aria-hidden="true"
          onClick={() => closeMobileMenu()}
        />
      )}

      {/* Sidebar Navigation */}
      <aside ref={drawer} onKeyDown={handleDrawerKeys} role={isMobileMenuOpen ? 'dialog' : undefined}
        aria-modal={isMobileMenuOpen || undefined} aria-label={isMobileMenuOpen ? 'Menu điều hướng' : undefined} className={`fixed md:static top-0 left-0 bottom-0 z-50 w-64 ${sidebarCollapsed ? 'md:w-20 md:px-2' : 'md:w-64'} survey-chrome border-r max-w-full overflow-y-auto p-4 flex flex-col justify-between shrink-0 transition-[width,transform,padding] duration-300 motion-reduce:transition-none ${
        isMobileMenuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible md:translate-x-0'
      }`}>
        <div>
          <div className="flex justify-between items-center gap-2 mb-8">
            <span className="survey-brand text-sm font-bold md:hidden">AI Survey Control Center</span>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              title={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
              aria-label={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
              aria-expanded={!sidebarCollapsed}
              aria-controls="main-navigation"
              className={`hidden md:block text-left text-base font-bold survey-brand rounded-lg ${sidebarCollapsed ? 'md:w-full md:flex md:justify-center md:py-1' : ''}`}
            >
              <span className={sidebarCollapsed ? 'md:hidden' : ''}>AI Survey Control Center</span>
              {sidebarCollapsed && <Menu size={24} className="hidden md:block" aria-hidden="true" />}
            </button>
            <button ref={closeButton} type="button" aria-label="Đóng menu" onClick={() => closeMobileMenu()} className="survey-control md:hidden rounded-lg p-1">
              <X size={20} />
            </button>
          </div>
          <nav id="main-navigation" aria-label="Điều hướng chính" className="space-y-4">
            {ROUTE_GROUPS.map(({ label, routes }) => (
              <section key={label} aria-label={label} className="space-y-1">
                <h2 className={`survey-group px-3 text-xs font-semibold uppercase tracking-wider ${sidebarCollapsed ? 'md:sr-only' : ''}`}>{label}</h2>
                {routes.map(({ id, label: name, icon: Icon, href }) => (
                  <a
                    key={id}
                    href={href}
                    title={name}
                    aria-label={name}
                    aria-current={activeTab.id === id ? 'page' : undefined}
                    onClick={() => {
                      if (isMobileMenuOpen) closeMobileMenu(mainContent.current);
                    }}
                    className={`survey-nav-item flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm transition-colors ${sidebarCollapsed ? 'md:justify-center md:px-2' : ''}`}
                  >
                    <Icon size={18} className="shrink-0" aria-hidden="true" />
                    <span className={sidebarCollapsed ? 'md:hidden' : ''}>{name}</span>
                  </a>
                ))}
              </section>
            ))}
          </nav>
        </div>
      </aside>

      {/* Main Area */}
      <main ref={mainContent} inert={isMobileMenuOpen} tabIndex={-1} className="survey-main flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="h-16 survey-chrome border-b px-4 md:px-6 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" aria-label="Mở menu" aria-controls="main-navigation" aria-expanded={isMobileMenuOpen} onClick={openMobileMenu} className="md:hidden survey-control p-2 rounded-lg">
                <Menu size={22} />
              </button>
              <h1 className="text-sm md:text-lg font-semibold tracking-wide survey-brand truncate">{activeTab.label}</h1>
            </div>
            <button type="button" aria-label={darkMode ? "Bật giao diện sáng" : "Bật giao diện tối"} onClick={toggleDemoTheme} className="survey-control shrink-0 p-2 rounded-lg border">
              {darkMode ? <Sun size={18} aria-hidden="true" className="text-yellow-400" /> : <Moon size={18} aria-hidden="true" />}
            </button>
          </header>

        {/* Dynamic Screen Area */}
        <div key={activeTab.id} className={activeTab.id === 'scenarios' ? 'min-h-0 flex-1 overflow-hidden' : 'min-h-0 flex-1 overflow-auto p-4 md:p-6'}>
          {children}
        </div>
      </main>
    </div>
  );
}


