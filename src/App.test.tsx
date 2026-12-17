import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { createDatabase, type WeightTrackerDB } from './repositories/db';
import { createDexieRepositories } from './repositories/dexieRepositories';
import { AppProvider } from './state/AppContext';

// Recharts depende de ResizeObserver para medir o container no jsdom.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock;

let db: WeightTrackerDB;
let seq = 0;

beforeEach(() => {
  seq++;
  db = createDatabase(`test-ui-${Date.now()}-${seq}`);
  window.localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.delete();
});

function renderApp(initialPath = '/') {
  const repos = createDexieRepositories(db);
  return render(
    <AppProvider repositories={repos}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>,
  );
}

describe('Fluxos principais da interface', () => {
  it('abre direto sem login, salva registro parcial com vírgula decimal e atualiza Evolução, Comparar e Histórico', async () => {
    const user = userEvent.setup();
    renderApp('/');

    // Estado vazio inicial
    expect(await screen.findByText('Comece registrando seu peso ou medidas')).toBeInTheDocument();

    // Abre modal de registro rápido
    await user.click(screen.getByRole('button', { name: /Fazer o primeiro registro/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Preenche apenas Peso (com vírgula) e Cintura + nota
    const weightInput = screen.getByLabelText(/^Peso/i);
    const waistInput = screen.getByLabelText(/^Cintura/i);
    const noteInput = screen.getByLabelText(/Observação/i);

    await user.type(weightInput, '82,4');
    await user.type(waistInput, '90,5');
    await user.type(noteInput, 'Em jejum');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    // Modal fecha e card de resumo neutro mostra 82,4 kg
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Último valor')).toBeInTheDocument();
    expect(screen.getAllByText('82,4 kg').length).toBeGreaterThanOrEqual(1);

    // Navega para Comparar (usa o primeiro link correspondente)
    await user.click(screen.getAllByRole('link', { name: 'Comparar' })[0]);
    expect(await screen.findByText('Cintura')).toBeInTheDocument();
    expect(screen.getAllByText('90,5 cm').length).toBeGreaterThanOrEqual(1);

    // Navega para Histórico, exclui Peso e usa Desfazer
    await user.click(screen.getAllByRole('link', { name: 'Histórico' })[0]);
    expect(await screen.findByText('Em jejum')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Excluir Peso' }));
    expect(await screen.findByText('Registro excluído')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));

    expect(await screen.findByText('82,4 kg')).toBeInTheDocument();
  });

  it('permite alternar tema e criar métrica customizada em Ajustes', async () => {
    const user = userEvent.setup();
    renderApp('/ajustes');

    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();

    // Alterna para tema escuro
    await user.click(screen.getByRole('radio', { name: 'Escuro' }));
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));

    // Cria métrica customizada
    await user.click(screen.getByRole('button', { name: /Nova métrica/i }));
    await user.type(screen.getByLabelText('Nome'), 'Glúteo');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Glúteo')).toBeInTheDocument();
  });
});
