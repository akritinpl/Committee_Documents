import Layout from "../components/Layout"

export default function Chat({ username }) {
  return (
    <Layout username={username}>
      <header className="shrink-0 px-8 py-5 border-b border-silver bg-white">
        <h1 className="font-heading font-bold text-delta text-navy">Chat</h1>
        <p className="text-sm text-grey mt-1">
          Ask questions about committee documents using the APPC ChatBot.
        </p>
      </header>
      <div className="flex-1 px-8 py-6">
        {/* chat content HERE */}
      </div>
    </Layout>
  )
}