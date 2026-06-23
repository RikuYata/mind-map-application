import MindElixir from "mind-elixir";
import "mind-elixir/style.css";
import "./style.css";

const mind = new MindElixir({
  el: "#map",
  direction: MindElixir.LEFT,
  draggable: true,
  contextMenu: true,
  toolBar: true,
  nodeMenu: true,
  keypress: true,
});

mind.init(MindElixir.new("中心トピック"));
