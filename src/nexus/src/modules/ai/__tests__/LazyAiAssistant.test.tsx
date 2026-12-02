import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyAiAssistant } from '../components/LazyAiAssistant';

const mockContext = {
  isEnabled: false,
  isOpen: false,
  close: jest.fn(),
};

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (
    _importer: () => Promise<unknown>,
    options: { loading?: React.ComponentType }
  ) => {
    const Loading = options.loading;
    return function MockDynamicComponent() {
      return Loading ? React.createElement(Loading) : null;
    };
  },
}));

jest.mock('../context/ai-assistant-provider', () => ({
  useAiAssistantContext: () => mockContext,
}));

describe('LazyAiAssistant loading state', () => {
  beforeEach(() => {
    mockContext.isEnabled = false;
    mockContext.isOpen = false;
    mockContext.close.mockReset();
  });

  it('does not render when the assistant feature is disabled', () => {
    render(<LazyAiAssistant />);

    expect(screen.queryByRole('dialog', { name: 'Ask AirQo' })).toBeNull();
  });

  it('keeps the loading drawer absent while closed', () => {
    mockContext.isEnabled = true;
    render(<LazyAiAssistant />);

    expect(screen.queryByRole('dialog', { name: 'Ask AirQo' })).toBeNull();
  });

  it('shows a closable drawer while the assistant chunk loads', async () => {
    mockContext.isEnabled = true;
    mockContext.isOpen = true;
    const user = userEvent.setup();
    render(<LazyAiAssistant />);

    expect(
      screen.getByRole('dialog', { name: 'Ask AirQo' })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading Ask AirQo assistant'
    );

    await user.click(screen.getByRole('button', { name: 'Close assistant' }));

    expect(mockContext.close).toHaveBeenCalledTimes(1);
  });
});
