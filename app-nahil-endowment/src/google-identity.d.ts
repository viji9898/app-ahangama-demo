interface GoogleCredentialResponse {
  credential: string
}

interface GoogleAccountsId {
  initialize(options: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
  }): void
  renderButton(
    parent: HTMLElement,
    options: {
      theme: 'outline'
      size: 'large'
      width: number
      text: 'signin_with'
      shape: 'rectangular'
    },
  ): void
}

interface Window {
  google?: {
    accounts: {
      id: GoogleAccountsId
    }
  }
}
