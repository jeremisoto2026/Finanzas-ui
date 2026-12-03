import { AuthProvider, AuthGate } from '@/contexts/AuthContext'
import { ConfirmationDialogProvider } from '@/components/ui/ConfirmationDialog'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/lib/query-client'

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmationDialogProvider>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </ConfirmationDialogProvider>
    </QueryClientProvider>
  )
}
