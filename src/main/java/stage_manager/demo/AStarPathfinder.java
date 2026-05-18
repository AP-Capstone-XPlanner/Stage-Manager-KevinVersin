package stage_manager.demo;

import java.util.ArrayList;

public class AStarPathfinder {
    ArrayList<Node> openList = new ArrayList<>();
    ArrayList<Node> closedList = new ArrayList<>();
    public Node getMinFNode() {
        // 1. 如果列表是空的，直接返回 null（防御性编程，防止越界报错）
        if (openList.isEmpty()) {
            return null;
        }

        // 2. 假设第一个节点就是 F 最小的
        Node minNode = openList.get(0);

        // 3. 遍历剩下的节点进行比较
        for (int i = 1; i < openList.size(); i++) {
            // 如果发现某个邻居格子的 F 值比目前已知的还要小
            if (openList.get(i).getF() < minNode.getF()) {
                minNode = openList.get(i); // 更新当前的“潜力股”节点
            }
        }

        return minNode; // 把这个最优的节点返回出去，作为 AI 的下一步
    }
    public ArrayList<Node> findPath(int[][] map, int startX, int startY, int endX, int endY) {
        int[] dx = {0, 0, -1, 1};
        int[] dy = {-1, 1, 0, 0};

        // 每次寻路前，确保清理干净上一次的残留缓存
        openList.clear();
        closedList.clear();

        Node startNode = new Node(startX, startY);
        openList.add(startNode);

        while (!openList.isEmpty()) {
            // 1. 挑出最优潜力股
            Node currentNode = getMinFNode();

            // 【修正一】：用坐标判断是否到达终点
            if (currentNode.getX() == endX && currentNode.getY() == endY) {
                // 【修正二】：顺藤摸瓜，通过 parent 倒推整条路线
                ArrayList<Node> finalPath = new ArrayList<>();
                Node temp = currentNode;
                while (temp != null) {
                    finalPath.add(0, temp); // 每次都插到最前面（Index 0），这样倒序就自动变成正序了！
                    temp = temp.parent; // 走向带它来的那个爸爸节点
                }
                return finalPath; // 成功把整条 3D 轨迹列表返回给组员！
            }

            // 2. 标记为已踩过（移出待办，加入已探索）
            openList.remove(currentNode);
            closedList.add(currentNode);

            // 3. 遍历邻居
            for (int i = 0; i < 4; i++) {
                int nx = currentNode.getX() + dx[i];
                int ny = currentNode.getY() + dy[i];

                // 假设地图是 10x10（实际可以根据 map.length 和 map[0].length 动态获取）
                if (nx < 0 || nx >= map.length || ny < 0 || ny >= map[0].length) continue;
                if (map[nx][ny] == 1) continue;

                Node neighbor = new Node(nx, ny);
                if (closedList.contains(neighbor)) continue;

                if (!openList.contains(neighbor)) {
                    neighbor.parent = currentNode; // 这一步就是顺藤摸瓜的纽带！
                    neighbor.setG(currentNode.getG() + 1);
                    neighbor.setH(Math.abs(nx - endX) + Math.abs(ny - endY));
                    neighbor.setF(neighbor.getG() + neighbor.getH());

                    openList.add(neighbor);
                }
            }
        }
        return null; // 翻遍了地图，说明路被道具完全堵死了
    }
}
