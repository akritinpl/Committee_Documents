import SidebarLayout from "../components/SidebarLayout";
import * as cls from "../styles/classes"

function Chat() {
  return (
    <SidebarLayout
      title="Chat"
      subtitle="Ask questions about committee documents using the APPC ChatBot."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full h-[calc(100vh-7rem)] max-h-[720px]">
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col">
          <h2 className="text-sm font-semibold text-blue-950 mb-3">
            Recent prompts
          </h2>
          <div className="flex-1 rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-xs text-gray-400 px-4 text-center">
            Recent conversation history will appear here.
          </div>
        </section>

        <section className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-sm text-gray-500">
              Start a conversation with the chatbot to get answers from
              uploaded committee documents.
            </p>
          </div>
          <div className="flex-1 px-5 py-4 overflow-y-auto">
            <div className="h-full rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400 px-6 text-center">
              Chat UI will be implemented here.
            </div>
          </div>
          <form className="px-5 py-4 border-t border-gray-100 flex gap-3">
            <input
              type="text"
              placeholder="Ask a question about APPC or committee documents..."
              className="flex-1 px-4 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition"
            />
            <button
              type="submit"
              className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-sm font-semibold rounded-lg shadow-sm shadow-orange-200 transition"
            >
              Send
            </button>
          </form>
        </section>
      </div>
    </SidebarLayout>
  );
}

export default Chat;

