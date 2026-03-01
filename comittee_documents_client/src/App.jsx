import { useEffect,useState } from "react"

function App() {
   const [message, setMessage] = useState("");
  // This is just a test to check if the backend is sending the response for the get request from the frontend. 
  // Remove once we officially start working on the project.
  useEffect(() => {
    fetch("http://localhost:8000/testapi1/hello/")
      .then((res) => res.json())
      .then((data) => setMessage(data.message))
      .catch((err) => console.error(err));
  }, []);

  return <h1>{message}</h1>;
}

export default App
