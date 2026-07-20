import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import NotFound from '@/pages/not-found';
import { AppShell } from '@/components/app-shell';

// Pages
import Dashboard from '@/pages/dashboard';
import TemplatesList from '@/pages/templates-list';
import TemplateBuilder from '@/pages/template-builder';
import GenerationWizard from '@/pages/generation-wizard';
import Verify from '@/pages/verify';

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/verify/:certId" component={Verify} />
      
      {/* App Routes wrapped in Shell */}
      <Route path="/">
        {() => (
          <AppShell>
            <Dashboard />
          </AppShell>
        )}
      </Route>
      <Route path="/templates">
        {() => (
          <AppShell>
            <TemplatesList />
          </AppShell>
        )}
      </Route>
      <Route path="/templates/new">
        {() => (
          <AppShell>
            <TemplateBuilder />
          </AppShell>
        )}
      </Route>
      <Route path="/templates/:id/edit">
        {() => (
          <AppShell>
            <TemplateBuilder />
          </AppShell>
        )}
      </Route>
      <Route path="/generate">
        {() => (
          <AppShell>
            <GenerationWizard />
          </AppShell>
        )}
      </Route>
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
