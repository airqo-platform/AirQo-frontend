import React from 'react';
import { render, screen } from '@testing-library/react';

jest.mock('@/modules/home/components', () => {
  const { createElement } = jest.requireActual('react') as typeof React;
  return {
    AdaptiveHomePage: () =>
      createElement(
        'main',
        { 'data-testid': 'adaptive-home' },
        'What would you like to look at?'
      ),
  };
});

import HomePage from '../page';

describe('individual home route', () => {
  it('always renders the adaptive home experience', () => {
    render(<HomePage />);

    expect(screen.getByTestId('adaptive-home')).toHaveTextContent(
      'What would you like to look at?'
    );
    expect(screen.queryByText('Quick Access')).not.toBeInTheDocument();
    expect(screen.queryByText('Onboarding Checklist')).not.toBeInTheDocument();
  });
});
