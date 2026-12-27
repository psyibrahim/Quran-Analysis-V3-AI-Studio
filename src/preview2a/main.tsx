import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Frame } from './design/Frame';
import { SearchView } from './SearchView';
import './design/paper.css';

createRoot(document.getElementById('preview')!).render(
  <StrictMode><Frame><SearchView /></Frame></StrictMode>
);

