import React from 'react'
import { render } from 'react-dom'
// Order matters: tokens, then Tailwind's preflight and page base, then the
// component recipes (so preflight's button reset can't undo them), then utilities.
import './styles/design-tokens.css'
import './scss/base.scss'
import './styles/components.css'
import './styles/utilities.css'
import Bootstrap from './bootstrap'
// import {createRoot} from "react-dom/client";

// let createdroot = false
// const rootNode = document.querySelector('#root')
// if (rootNode && !createdroot) {
//   createdroot = true
//   const root = createRoot(rootNode, {})
//   root.render(<React.StrictMode><Bootstrap/></React.StrictMode>)
// }

render(<React.StrictMode><Bootstrap/></React.StrictMode>, document.getElementById('root'))