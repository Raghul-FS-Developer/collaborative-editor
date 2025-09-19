import React, {
  useMemo,
  useState,
  useCallback,
  useEffect,
} from "react";
import { createEditor, Editor, Transforms } from "slate"; //slate instance
import { Slate, Editable, withReact, ReactEditor } from "slate-react";
import { io } from "socket.io-client";
import { v4 as uuid } from "uuid";
import { LogOut } from "lucide-react";

const ListEditor = ({ onLogin, user }) => {
  const url = "http://localhost:4000";

  const [aboveLine, setAboveLine] = useState(null);
  const [currentLine, setCurrentLine] = useState(null);
  const [belowLine, setBelowLine] = useState(null);
  // const [isEditorFocused,setIsEditorFocused] = useState(null)

  const [socket, setSocket] = useState(null);
  const [locks, setLocks] = useState({}); // {nodeId: username}
  const [prevLine, setPrevLine] = useState(null);

  // Default: 20 empty lines

  const [value, setValue] = useState(null);
  const editor = useMemo(() => withReact(createEditor()), []);

  useEffect(() => {
    let socketIo = io(url);
    setSocket(socketIo);

    // Listen for events from server

    socketIo.on("inital_linelocks", (data) => {
      // To update locks on intial render
      Object.values(data).forEach((data) =>
        setLocks({ [data.nodeId]: data.username })
      );
      // setLocks(data);
    });
    socketIo.on("updated_lines", (data) => {
      // To get updated data on inital render
      if (data && data.length > 0) {
        setValue(data);
      }
    });

    socketIo.on("live_updates", (data) => {
      if (data && data.length > 0) {
        setValue(data);
      }
    });

    socketIo.on("line_locked", ({ nodeId, username }) => {
      setLocks((prev) => ({ ...prev, [nodeId]: username }));
    });

    socketIo.on("line_unlocked", ({ nodeId }) => {
      setLocks((prev) => {
        const updated = { ...prev };
        delete updated[nodeId];
        return updated;
      });
    });

    return () => {
      socketIo?.disconnect();
    };
  }, []);

  // Render element with line numbers
  const renderElement = useCallback(
    (props) => {
      const { attributes, children, element } = props;
      const path = ReactEditor.findPath(editor, element);
      const lineIndex = path[0];
      const nodeId = element?.id;

      return (
        <div
          {...attributes}
          className={`flex items-start relative ${
            locks[nodeId] && locks[nodeId] !== user
              ? "bg-gray-200 text-gray-500  pointer-events-none select-none cursor-not-allowed"
              : ""
          }`}
          contentEditable={
            locks[nodeId] && locks[nodeId] !== user ? false : null
          }
        >
          {/* Line number */}
          <div
            contentEditable={false}
            className="text-gray-400 w-8 text-right mr-2 select-none pointer-events-none shrink-0"
          >
            {lineIndex + 1}
          </div>

          {/* Editable text with right padding to avoid overlap */}
          <div className="flex-1 min-h-[24px] focus:outline-none break-words pr-32 w-1/2">
            {children}
          </div>

          {/* Lock indicator (floats on the right, aligned with line height) */}
          {locks[nodeId] && (
            <div
              contentEditable={false}
              className="absolute right-2 top-0 h-full flex items-center text-sm text-gray-600 italic whitespace-nowrap select-none pointer-events-none"
            >
              {locks[nodeId] === user
                ? "✍️ You are editing"
                : `🔒 ${locks[nodeId]} is editing`}
            </div>
          )}
        </div>
      );
    },
    [locks, editor] // editors,user
  );

  //   useEffect(()=>{
  // console.log('val',value)
  //   },[value])
  //   useEffect(()=>{
  // console.log('locks',locks)
  //   },[locks])
 
 
  const handleChange = (newValue) => {
    let updatedValue = [...newValue];
 let timer;
    if (editor.selection) {
      // clearTimeout(timer)
      // To get the data of the selection

      const { path } = editor.selection.focus;
      const CurrentlineIndex = path[0]; // always the block index
      const node = editor.children[CurrentlineIndex]; // direct block

      const currentNodeId = node?.id;
      const aboveNode = editor.children[CurrentlineIndex - 1]; // TO find the above line nodeID
      const aboveNodeId = aboveNode?.id;
      const belowNode = editor.children[CurrentlineIndex + 1]; // TO find the above line nodeID
      const belowNodeId = belowNode?.id;
      setAboveLine(aboveNodeId);
      setBelowLine(belowNodeId);
      setCurrentLine(node);

      // Assign new ID to new node // Enter button event
      if (newValue.length > value.length) {
        updatedValue = updatedValue.map((node, i) => {
          if (!node.id || (i > 0 && node.id === updatedValue[i - 1].id)) {
            return { ...node, id: uuid() };
          }
          return node;
        });

        const newCurrentNodeId = updatedValue[CurrentlineIndex].id;

        if (prevLine !== newCurrentNodeId) {
          socket?.emit("line_unlocked", { nodeId: prevLine });
          socket?.emit("line_locked", {
            nodeId: newCurrentNodeId,
            username: user,
          });
        }

        setPrevLine(newCurrentNodeId);
        socket.emit("live_updates", updatedValue);

        return;
      }
      
      if (node && node.id) {
        if (prevLine !== null && prevLine !== currentNodeId) {
          // To avoid on intial click
          // console.log('inside socket unlock event')
          socket.emit("line_unlocked", { nodeId: prevLine });
        }

        if (prevLine !== currentNodeId) {
          // console.log('inside socket lock event')
          socket?.emit("line_locked", {
            nodeId: currentNodeId,
            username: user,
          });
        }
        clearTimeout(timer)
        console.log(currentNodeId)
        timer = setTimeout(()=>{
        socket.emit("line_unlocked", { nodeId: currentNodeId});
      },500)
     
        setPrevLine(currentNodeId);
      }
      setValue(updatedValue);
      socket.emit("live_updates", updatedValue);
    }
  };

  const handleBlur = (e) => {
    //custom handle blur

    const parent = document.querySelector(".parent");
    const next = e.relatedTarget;

    if (!next) {
      // focus left the window/app entirely
      return;
    }

    if (parent.contains(next)) {
      // still inside parent (but not inside child)
      Object.entries(locks).forEach(([key, value]) => {
        if (value === user) {
          socket.emit("line_unlocked", { nodeId: key });

          return;
        }
      });
    }
  };

  const keyDown = (e) => {
    console.log(e.code, "is pressed");
    if (e.key === "Backspace" && editor.selection.focus.offset === 0) {
      Object.entries(locks).forEach(([key, value]) => {
        if (aboveLine === key) {
          e.preventDefault();
        }
      });
    }
    if (
      e.key === "Delete" &&
      currentLine.children[0].text.length === editor.selection.focus.offset
    ) {
      Object.entries(locks).forEach(([key, value]) => {
        if (belowLine === key) {
          e.preventDefault();
        }
      });
    }
  };
  const handleLogout = () => {
    sessionStorage.removeItem("username");
    onLogin(null);
  };
  return (
    <div
      className="parent flex flex-col min-h-screen bg-gray-50 p-4"
      tabIndex={-1}
      onBlur={handleBlur}
    >
      {/* Top bar with logout button */}
      <div className="w-full flex justify-end mb-4">
        <button
          onClick={handleLogout}
          className="
        flex items-center gap-2
        bg-red-500 text-white px-4 py-2 rounded-lg shadow
        hover:bg-red-600 transition
      "
        >
          <LogOut size={18} />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>

      {/* Editor container */}
      <div
        className="w-full sm:w-4/5 mx-auto bg-white p-4 shadow-lg rounded-lg"
        // onBlur={handleBlur}
      >
        {value ? (
          <Slate
            key={JSON.stringify(value)}
            editor={editor}
            initialValue={value}
            onChange={handleChange}
          >
            <Editable
              renderElement={renderElement}
              placeholder="Start typing..."
              spellCheck
              autoFocus
              className="outline-none"
              onKeyDown={keyDown}
            />
          </Slate>
        ) : (
          <div className="animate-pulse space-y-4 w-full">
            <div className="h-4 bg-gray-300 rounded w-3/4"></div>
            <div className="h-4 bg-gray-300 rounded w-1/2"></div>
            <div className="h-4 bg-gray-300 rounded w-full"></div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ListEditor;
