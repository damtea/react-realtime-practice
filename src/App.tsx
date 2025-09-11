import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import dayjs from "dayjs";
import EmojiPicker, { Theme, type EmojiClickData } from "emoji-picker-react";
import {
  Edit3Icon,
  ReplyIcon,
  SendHorizonalIcon,
  SmileIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import TypingAnimation from "./assets/typing.gif";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog";
import { Input } from "./components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./components/ui/popover";
import { ScrollArea } from "./components/ui/scroll-area";
import { Textarea } from "./components/ui/textarea";
import { cn } from "./lib/utils";

const ENDPOINT = `localhost:4000/api`;

export type TMessage = {
  message_id: string;
  client_id: string;
  topic: string;
  message: string;
  created_at: string;
  type: string;
  isTyping: boolean;
  users?: string[];
};

function App() {
  const storedUser = localStorage.getItem("client_id");
  const storedTopic = localStorage.getItem("topic");
  const newUserRef = useRef<HTMLInputElement>(null);
  const newTopicRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null); // Ref for emoji picker
  const socketRef = useRef<WebSocket | null>(null);
  const isInitialRender = useRef(true);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [currentUser, setCurrentUser] = useState(storedUser);
  const [currentTopic, setCurrentTopic] = useState(storedTopic);
  const [connectionStatus, setConnectionStatus] = useState(false);
  const [messages, setMessages] = useState<TMessage[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [isSubmitting, startSubmitting] = useTransition();
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const messageDates = [
    ...new Set(
      messages.map((item) => dayjs(item.created_at).format("DD MMMM YYYY"))
    ),
  ];

  useEffect(() => {
    if (currentUser && currentTopic) {
      socketRef.current = new WebSocket(
        `ws://${ENDPOINT}/realtime/subscribe/${currentTopic}/${currentUser}`
      );
      const socket = socketRef.current;
      socket.onopen = () => {
        if (!connectionStatus) setConnectionStatus(true);
        toast.success("Successfully connected to the Chat server");
      };

      socket.onmessage = (e) => {
        try {
          const receivedData = JSON.parse(e.data) as TMessage;
          if (receivedData.type === "message") {
            if (
              messages.findIndex(
                (i) => i.message_id === receivedData.message_id
              ) === -1
            ) {
              setMessages((prev) => [...prev, receivedData]);
              // scrollToBottom();
            }
          } else if (receivedData.type === "typing") {
            setTypingUsers((prev) => {
              const user = receivedData.client_id;
              if (receivedData.isTyping && !prev.includes(user)) {
                return [...prev, user];
              } else if (!receivedData.isTyping && prev.includes(user)) {
                return prev.filter((u) => u !== user);
              }
              return prev;
            });
            // scrollToBottom();
          } else if (receivedData.type === "online_users") {
            setOnlineUsers(receivedData.users || []);
            // scrollToBottom();
          }
        } catch (error) {
          console.log(error);
        }
      };

      socket.onclose = (event) => {
        setConnectionStatus(false);
        setTypingUsers([]);
        setMessages([]);
        toast.dismiss();
        if (event.code === 1008 && event.reason === "Room is full") {
          toast.error("Room is full");
        } else if (event.code === 1008) {
          toast.error("Cannot join: client_id is required");
        } else {
          toast.error("You're not connected to the Chat server");
        }
      };

      return () => {
        socket.close();
      };
    }
  }, [ENDPOINT, currentUser, currentTopic]);

  useEffect(() => {
    if (isInitialRender.current || messages.length > 0) {
      scrollToBottom();
      isInitialRender.current = false;
    }
  }, [messages]);
  useEffect(() => {
    if (typingUsers.length > 0) {
      scrollToBottom();
    }
  }, [typingUsers]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowEmojiPicker(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setShowEmojiPicker(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Handle typing detection
  const handleTyping = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN && currentUser) {
      socketRef.current.send(
        JSON.stringify({
          type: "typing",
          client_id: currentUser,
          isTyping: true,
        })
      );

      // Clear typing status after 2 seconds of inactivity
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current?.send(
          JSON.stringify({
            type: "typing",
            client_id: currentUser,
            isTyping: false,
          })
        );
      }, 2000);
    }
  };

  const stopTyping = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN && currentUser) {
      // Clear any pending typing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      // Send isTyping: false immediately
      socketRef.current.send(
        JSON.stringify({
          type: "typing",
          client_id: currentUser,
          isTyping: false,
        })
      );
    }
  };

  const scrollToBottom = () => {
    const contentDiv = scrollViewportRef.current;
    if (contentDiv && contentDiv.parentElement) {
      const viewport = contentDiv.parentElement.querySelector(
        "[data-radix-scroll-area-viewport]"
      ) as HTMLDivElement;
      if (viewport) {
        viewport.scrollTo({
          top: viewport.scrollHeight,
          behavior: "smooth",
        });
      }
    }
  };

  const handleEmojiClick = (emoji: EmojiClickData) => {
    if (messageRef.current) {
      const textarea = messageRef.current;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      // Insert emoji at cursor position
      textarea.value = value.slice(0, start) + emoji.emoji + value.slice(end);
      textarea.selectionStart = textarea.selectionEnd =
        start + emoji.emoji.length;
      textarea.focus();
    }
  };

  const handleSendMessage = () => {
    const message = messageRef.current?.value.trim();
    if (message) {
      startSubmitting(async () => {
        try {
          await fetch(`http://${ENDPOINT}/realtime/send-message`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              client_id: currentUser,
              topic: currentTopic,
              message: message,
            }),
          });

          if (messageRef.current?.value) messageRef.current.value = "";

          messageRef.current?.focus();

          stopTyping();
        } catch (error) {
          console.log(error);
          toast.error("Cannot Send Message");
        }
      });
    } else {
      if (messageRef.current?.value) messageRef.current.value = "";
      messageRef.current?.focus();
    }
  };

  function resetUser() {
    localStorage.removeItem("client_id");
    localStorage.removeItem("topic");
    setCurrentUser(null);
    setCurrentTopic(null);
    socketRef.current?.close();
  }

  if (!currentUser || !currentTopic) {
    return (
      <Dialog open={!!!currentUser || !!!currentTopic}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>User Detail</DialogTitle>
            <DialogDescription>Enter your username</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const newUserName = newUserRef.current?.value;
              const newTopic = newTopicRef.current?.value;
              if (newUserName && newTopic) {
                localStorage.setItem("client_id", newUserName.toString());
                localStorage.setItem("topic", newTopic.toString());
                setCurrentUser(newUserName.toString());
                setCurrentTopic(newTopic.toString());
                messageRef.current?.focus();
              }
            }}
          >
            <Input
              autoFocus
              ref={newUserRef}
              required
              placeholder="Type your username here"
            />
            <Input ref={newTopicRef} required placeholder="Room ID" />
            <Button type="submit">Submit</Button>
          </form>
        </DialogContent>
      </Dialog>
    );
  } else if (!connectionStatus) {
    return (
      <div className="flex flex-col justify-center items-center bg-muted h-dvh">
        <p>Something went wrong while trying to connect to the chat room...</p>
        <p>Please try another room</p>
        <Button className="mt-4" onClick={resetUser}>
          Change Room
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-center bg-muted h-dvh">
      <main className="flex flex-col bg-background shadow-lg mx-auto p-4 rounded max-w-lg h-[80dvh] container">
        <p className="font-semibold text-lg">Hi, {currentUser}</p>
        <p
          className={cn(
            "mb-2 font-semibold text-xs",
            connectionStatus ? "text-green-600" : "text-red-500"
          )}
        >
          {connectionStatus ? "Online" : "Offline"}
        </p>
        <p className="text-sm">Welcome to my practice chat app</p>
        <p className="text-sm">
          Feel free to send any message to this chat room
        </p>
        <p className="mt-2 font-medium text-center text-sm cursor-pointer">
          Room ID: {currentTopic}
        </p>

        <Popover>
          <PopoverTrigger asChild>
            <p className="mt-1 font-medium text-center text-green-600 text-sm cursor-pointer">
              Online Users: {onlineUsers.length}
            </p>
          </PopoverTrigger>
          <PopoverContent>
            <div>
              <p className="mb-1 font-semibold text-accent-foreground text-center text-xs">
                Online Users
              </p>
              {onlineUsers.map((item) => {
                return (
                  <div
                    key={item}
                    className="flex items-center gap-2 my-1 font-medium text-sm"
                  >
                    <div className="bg-green-600 rounded-full size-1.5" />
                    <p>{item}</p>
                  </div>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
        <Button className="mt-2" variant="secondary" onClick={resetUser}>
          Change Room
        </Button>
        <ScrollArea
          className="flex-1 bg-slate-700 mt-2 p-2 rounded-xs h-[220px]"
          ref={scrollViewportRef}
        >
          {messageDates.map((created_at) => {
            const data = messages.filter(
              (i) => dayjs(i.created_at).format("DD MMMM YYYY") === created_at
            );
            return (
              <div className="flex flex-col flex-1 gap-4" key={created_at}>
                <p className="font-light text-center text-muted text-xs">
                  {created_at}
                </p>
                {data.map((item) => {
                  const isYou = item.client_id === currentUser;

                  return (
                    <ContextMenu key={item.message_id}>
                      <ContextMenuTrigger asChild>
                        <div
                          className={cn(
                            "relative bg-green-50 shadow shadow-slate-500 px-2 py-3 rounded-2xl min-w-[250px]",
                            isYou ? "self-end " : "self-start "
                          )}
                        >
                          <p className="mb-0.5 font-semibold text-muted-foreground text-xs">
                            {item.client_id === currentUser
                              ? "You"
                              : item.client_id}
                          </p>
                          <p className="font-medium text-wrap whitespace-pre-line">
                            {item.message}
                          </p>
                          <p className="text-right mt-1 text-[11px] text-muted-foreground">
                            {dayjs(item.created_at).format("hh:mm A")}
                          </p>
                          <div
                            className={cn(
                              "absolute bg-green-50 size-4",
                              isYou
                                ? "rounded-tl-[200px] rounded-tr-lg right-0 bottom-0"
                                : "rounded-tr-[200px] rounded-bl-lg bottom-0 left-0"
                            )}
                          />
                        </div>
                      </ContextMenuTrigger>
                      <ContextMenuContent className="rounded">
                        <ContextMenuItem className="cursor-pointer">
                          Reply
                          <ContextMenuShortcut>
                            <ReplyIcon className="size-3" />
                          </ContextMenuShortcut>
                        </ContextMenuItem>
                        {isYou && (
                          <ContextMenuItem className="cursor-pointer">
                            Edit
                            <ContextMenuShortcut>
                              <Edit3Icon className="size-3" />
                            </ContextMenuShortcut>
                          </ContextMenuItem>
                        )}
                        <ContextMenuItem className="cursor-pointer">
                          Delete
                          <ContextMenuShortcut>
                            <Trash2Icon className="size-3" />
                          </ContextMenuShortcut>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })}
              </div>
            );
          })}

          {typingUsers.length > 0 && (
            <div className="text-muted-foreground text-sm italic self-start">
              <img
                src={TypingAnimation}
                className="h-10"
                // autoplay
              />
            </div>
          )}
        </ScrollArea>

        <form
          className="relative flex items-center gap-2 mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            handleSendMessage();
          }}
        >
          <Textarea
            onInput={handleTyping}
            placeholder="Type your message..."
            required
            ref={messageRef}
            autoFocus
            rows={1}
            className="min-h-auto resize-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault(); // prevent newline
                handleSendMessage();
              }
              // if shift+enter => default behavior inserts newline
            }}
          />
          <Button
            type="button"
            variant="secondary"
            className="rounded-full"
            size="icon"
            onClick={() => setShowEmojiPicker((prev) => !prev)}
          >
            <SmileIcon />
          </Button>

          {/* {showEmojiPicker && ( */}
          <div className="right-15 bottom-10 z-50 absolute" ref={pickerRef}>
            <EmojiPicker
              open={showEmojiPicker}
              onEmojiClick={handleEmojiClick}
              lazyLoadEmojis
              autoFocusSearch
              skinTonesDisabled
              searchDisabled
              previewConfig={{
                showPreview: false,
              }}
              theme={Theme.LIGHT}
            />
          </div>
          {/* )} */}
          <Button
            size="icon"
            // variant={"secondary"}
            className="rounded-full"
            type="submit"
            isLoading={isSubmitting}
          >
            <SendHorizonalIcon />
          </Button>
        </form>
      </main>
    </div>
  );
}

export default App;
