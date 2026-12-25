// Ponto de entrada do navegador: decide o modo leve, conecta ao servidor e
// monta o React.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { enableLowFx, isLowEndDevice } from './game/performance';
import { gameClient } from './net/gameClient';
import './styles.css';

if (isLowEndDevice()) enableLowFx();
gameClient.connect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
