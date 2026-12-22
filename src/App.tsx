import { useEffect, useState } from 'react';
import { BoosterPanel } from './components/BoosterPanel';
import { BuffPanel } from './components/BuffPanel';
import { HelpCard, SubBar, TopBar } from './components/Header';
import { LiberationPanel } from './components/LiberationPanel';
import { LogPanel } from './components/LogPanel';
import { RunePanel } from './components/RunePanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SetupOverlay } from './components/SetupOverlay';
import { SplitPanel } from './components/SplitPanel';
import { useToggle } from './hooks';

type Tab = 'alarm' | 'split' | 'liberation';
const TABS: [Tab, string][] = [['alarm', '⏰ 알리미'], ['split', '💰 분배 계산기'], ['liberation', '🔓 해방계산']];
const tabFromHash = (): Tab => TABS.find(([id]) => id !== 'alarm' && location.hash === `#${id}`)?.[0] ?? 'alarm';

function App() {
  const [help, toggleHelp] = useToggle();
  const [tab, setTab] = useState(tabFromHash);
  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  return (
    <>
      <div className="shell">
        <TopBar onHelp={toggleHelp} />
        <HelpCard hidden={!help} />
        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <a key={id} href={id === 'alarm' ? '#' : `#${id}`} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)}>{label}</a>
          ))}
        </nav>
        {/* 감시는 탭과 상관없이 계속 돌아야 하므로 알리미 화면은 숨기기만 함 */}
        <div hidden={tab !== 'alarm'}>
          <SubBar />
          <div className="panels">
            <RunePanel />
            <BuffPanel />
            <BoosterPanel />
            <SettingsPanel />
            <LogPanel />
          </div>
        </div>
        {tab === 'split' && <SplitPanel />}
        {tab === 'liberation' && <LiberationPanel />}
      </div>
      <SetupOverlay />
    </>
  );
}

export default App;
