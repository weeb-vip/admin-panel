import React, {Suspense} from 'react'
import {
  BrowserRouter as Router,
  Route, Routes,
} from 'react-router-dom'
import {faCompass} from '@fortawesome/free-solid-svg-icons'
import Shell from "../layouts/shell";
import DefaultLayout from "../layouts/default";
import FullWidthLayout from "../layouts/fullWidth";
import AuthHandler from "../auth";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
// import ProtectedAuth from './components/protectedRoute'

export default function App() {
  const Overview = React.lazy(() => import('./overview'))
  const LinkToTheTVDB = React.lazy(() => import('./index'))
  const AuditLog = React.lazy(() => import('./audit'))
  const Search = React.lazy(() => import('./search'))
  const Show = React.lazy(() => import('./show'))
  const SeasonalLinking = React.lazy(() => import('./seasonal-linking'))
  const Scrapes = React.lazy(() => import('./scrapes'))
  const ScrapeRun = React.lazy(() => import('./scrapes/run'))
  const Users = React.lazy(() => import('./users'))
  const Tags = React.lazy(() => import('./tags'))
  const FieldPriority = React.lazy(() => import('./field-priority'))
  const Manga = React.lazy(() => import('./manga'))
  return (
    <Router>
      <Shell>
        <Suspense fallback={<Loader/>}>
          <Routes>
            <Route path="/" element={<DefaultLayout><Overview/></DefaultLayout>}/>
            <Route path="/link" element={<DefaultLayout><LinkToTheTVDB/></DefaultLayout>}/>
            <Route path="/audit" element={<DefaultLayout><AuditLog/></DefaultLayout>}/>
            <Route path="/search" element={<DefaultLayout><Search/></DefaultLayout>}/>
            <Route path="/seasonal" element={<DefaultLayout><SeasonalLinking/></DefaultLayout>}/>
            <Route path="/tags" element={<DefaultLayout><Tags/></DefaultLayout>}/>
            <Route path="/tags/:slug" element={<DefaultLayout><Tags/></DefaultLayout>}/>
            <Route path="/scrapes" element={<DefaultLayout><Scrapes/></DefaultLayout>}/>
            <Route path="/scrapes/:name" element={<DefaultLayout><ScrapeRun/></DefaultLayout>}/>
            <Route path="/field-priority" element={<DefaultLayout><FieldPriority/></DefaultLayout>}/>
            <Route path="/manga/:id" element={<DefaultLayout><Manga/></DefaultLayout>}/>
            <Route path="/users" element={<DefaultLayout><Users/></DefaultLayout>}/>
            <Route path="/users/:id" element={<DefaultLayout><Users/></DefaultLayout>}/>
            <Route path="/show/:id" element={<FullWidthLayout><Show /></FullWidthLayout>}/>
            <Route path="/show/:id/custom" element={<FullWidthLayout><Show /></FullWidthLayout>}/>
            <Route path="*" element={
              <DefaultLayout>
                <EmptyState size="default" icon={faCompass} heading="Not found"
                            message="There is no page at this address."/>
              </DefaultLayout>
            }/>
          </Routes>
        </Suspense>
      </Shell>
      <AuthHandler/>
    </Router>
  )
}
