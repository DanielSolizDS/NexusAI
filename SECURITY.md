# Segurança e privacidade da prévia

A conexão de mercado envia consultas públicas à Deriv via TLS. O aplicativo não solicita credenciais de corretora. O histórico SQLite fica no perfil local do usuário e o CSV é exportado por ação explícita. Não há telemetria de tela. O renderer carrega arquivos locais, usa sandbox e context isolation. Mensagens sensíveis são validadas no processo principal. A aplicação inicia parada.

O pipeline verifica dependências npm e gera hashes do instalador e do ZIP. A prévia não possui assinatura Authenticode. Para reportar um problema, use o canal de segurança privado do repositório se disponível. Não inclua tokens, dados de conta ou capturas sensíveis em issues públicas.
