import {
  BarChart3, Brain, ClipboardList, Database, Globe, History, LayoutDashboard,
  ListOrdered, ScanLine, Settings, Smartphone, Users, Workflow, Layers,
} from 'lucide-react';

const groups = [
  {
    label: 'Workspace',
    routes: [
      { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
      { id: 'devices', label: 'Thiết bị', icon: Smartphone },
      { id: 'profiles', label: 'Hồ sơ', icon: Users },
      { id: 'platforms', label: 'Nền tảng khảo sát', icon: Globe },
      { id: 'surveys', label: 'Danh sách khảo sát', icon: ClipboardList },
      { id: 'sessions', label: 'Phiên khảo sát', icon: Layers },
      { id: 'live-inspector', label: 'Live Inspector', icon: ScanLine },
    ],
  },
  {
    label: 'Automation',
    routes: [
      { id: 'scenarios', label: 'Kịch bản', icon: Workflow },
      { id: 'queue', label: 'Hàng đợi', icon: ListOrdered },
      { id: 'ai-engine', label: 'AI Engine', icon: Brain },
      { id: 'memory-engine', label: 'Memory Engine', icon: Database },
    ],
  },
  {
    label: 'System',
    routes: [
      { id: 'analytics', label: 'Thống kê', icon: BarChart3 },
      { id: 'logs', label: 'Nhật ký', icon: History },
      { id: 'settings', label: 'Cài đặt', icon: Settings },
    ],
  },
];

export const ROUTE_GROUPS = groups.map(({ label, routes }) => ({
  label,
  routes: routes.map((route) => ({ ...route, href: '#/' + route.id })),
}));

const routesByHash = new Map(
  ROUTE_GROUPS.flatMap(({ routes }) => routes.map((route) => [route.href, route])),
);

export function readRoute() {
  const [path, query] = window.location.hash.split('?');
  const route = routesByHash.get(path) ?? routesByHash.get('#/dashboard');
  if (route.id !== 'live-inspector' || !query) return route;
  return { ...route, href: window.location.hash, deviceId: new URLSearchParams(query).get('device') };
}

