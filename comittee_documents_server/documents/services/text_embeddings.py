import requests
import os


class TextEmbeddings:

    TEXT_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings"
    OPEN_ROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")
    TEXT_EMBEDDINGS_MODEL = "qwen/qwen3-embedding-8b"
    
    def __init__(self):
        
        self.headers = {
            "Authorization": f"Bearer {self.OPEN_ROUTER_API_KEY}",
            "Content-Type": "application/json",
        }

    def text_embeddings_query(self,raw_user_query):
        response = self.chunk_embeddings_query([raw_user_query])

        if response["success"] == True:
            embeddings_result = response["data"]
            return embeddings_result[0]

        #AI Model fail to generate the text embeddings for the provided user query
        return []



    def chunk_embeddings_query(self,chunk_text_list):
        embeddings_response = requests.post(
            self.TEXT_EMBEDDINGS_URL,
            headers = self.headers,
            json={
                "model" : self.TEXT_EMBEDDINGS_MODEL,
                "input": chunk_text_list,
            }
        )

        if embeddings_response.status_code != 200:
            return {
                "success" : False,
                "error" : embeddings_response.json()
            }
        
        embeddings_data = embeddings_response.json()

        embeddings_result = []
        for _, item in enumerate(embeddings_data["data"]):
            embeddings_result.append(item["embedding"])
        

        return {"success":True,"data":embeddings_result}

        
        
