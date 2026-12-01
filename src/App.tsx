import { Routes, Route, Navigate } from 'react-router'
import Landing from '@/pages/Landing'
import Shell from '@/components/layout/Shell'
import Placeholder from '@/pages/Placeholder'
import { NAV } from '@/components/layout/nav'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      {(Object.keys(NAV) as (keyof typeof NAV)[]).map((surface) => (
        <Route key={surface} path={`/${surface}`} element={<Shell surface={surface} />}>
          <Route index element={<Navigate to={NAV[surface][0].to} replace />} />
          {NAV[surface].map((item) => (
            <Route key={item.to} path={item.to.split('/').pop()} element={<Placeholder title={item.label} />} />
          ))}
        </Route>
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
