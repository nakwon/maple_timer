// 해방 계산기만 따로 보는 페이지 (/liberation/) — 알리미의 화면 감시 코드는 싣지 않음
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { LiberationPanel } from './components/LiberationPanel'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="shell solo">
      <LiberationPanel standalone />
    </div>
  </StrictMode>,
)
