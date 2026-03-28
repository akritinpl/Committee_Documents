from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from .services.rag_service import RAGService

@api_view(['POST'])
def chat_query_view(request):
    user_query = request.data.get('query')
    
    if not user_query:
        return Response({"error": "No query provided."}, status=400)

    try:
        rag = RAGService()
        result = rag.generate_answer(user_query)
        
        return Response(result, status=status.HTTP_200_OK)
        
    except Exception as e:
        print(f"RAG Error: {e}")
        return Response({"error": str(e)}, status=500)