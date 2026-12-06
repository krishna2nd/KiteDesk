import React from 'react';
import { Layout, Menu, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { DashboardOutlined, SettingOutlined } from '@ant-design/icons';

export type AppTab = 'dashboard' | 'settings';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const MENU_ITEMS: MenuProps['items'] = [
  {
    key: 'dashboard',
    icon: <DashboardOutlined />,
    label: 'Dashboard',
  },
  {
    key: 'settings',
    icon: <SettingOutlined />,
    label: 'Settings',
  },
];

export const TopBar: React.FC<TopBarProps> = ({ activeTab, onSelectTab }) => {
  return (
    <Layout.Header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 30,
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: 0,
        height: 56,
        lineHeight: '56px',
      }}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6">
        <Typography.Link
          href="#dashboard"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('dashboard');
          }}
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: '#0f172a',
            letterSpacing: '-0.02em',
            whiteSpace: 'nowrap',
          }}
        >
          KiteDesk
        </Typography.Link>

        <nav aria-label="Primary navigation">
          <Menu
            mode="horizontal"
            disabledOverflow
            selectedKeys={[activeTab]}
            items={MENU_ITEMS}
            onClick={(info) => onSelectTab(info.key as AppTab)}
            style={{
              borderBottom: 'none',
              background: 'transparent',
              minWidth: 220,
              justifyContent: 'flex-end',
              lineHeight: '54px',
            }}
          />
        </nav>
      </div>
    </Layout.Header>
  );
};
