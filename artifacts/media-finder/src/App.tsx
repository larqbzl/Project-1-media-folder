import { Switch, Route, Router as WouterRouter, Link, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Settings as SettingsIcon } from "lucide-react";
import { useEffect } from "react";

import SearchTab from "@/pages/SearchTab";
import BatchTab from "@/pages/BatchTab";
import ProjectsTab from "@/pages/ProjectsTab";
import SettingsPage from "@/pages/SettingsPage";

const queryClient = new QueryClient();

function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border sticky top-0 bg-background/95 backdrop-blur z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold text-primary tracking-tight">MEDIA FINDER</h1>
            <nav className="flex items-center gap-1">
              <Link href="/" className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${location === '/' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent/10'}`}>Search</Link>
              <Link href="/batch" className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${location === '/batch' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent/10'}`}>Batch</Link>
              <Link href="/projects" className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${location === '/projects' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent/10'}`}>Projects</Link>
            </nav>
          </div>
          <Link href="/settings" className={`p-2 rounded-md text-muted-foreground hover:text-foreground transition-colors ${location === '/settings' ? 'text-primary' : ''}`}>
            <SettingsIcon className="w-5 h-5" />
          </Link>
        </div>
      </header>
      <main className="flex-1 container mx-auto px-4 py-6">
        {children}
      </main>
    </div>
  );
}

function App() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Layout>
            <Switch>
              <Route path="/" component={SearchTab} />
              <Route path="/batch" component={BatchTab} />
              <Route path="/projects" component={ProjectsTab} />
              <Route path="/settings" component={SettingsPage} />
            </Switch>
          </Layout>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
