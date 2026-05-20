package stage_manager.demo; // 注意：如果你的包名不是 com.example.demo，请改成你实际的包名

import org.springframework.web.bind.annotation.*;
import java.util.ArrayList;
import java.util.List;

@RestController
// @CrossOrigin 是一个极其重要的云平台配置！它允许不同网址的前端（比如你们组员的3D网页）跨域访问你的 Java 后端，防止被浏览器拦截
@CrossOrigin
public class StageController {

    // 1. 创建一个固定的、全局的道具列表 (类属性)
    private static List<Prop> propsList = new ArrayList<>();

    // 使用 Java 的静态代码块（Static Block），在程序刚启动时初始化舞台上的道具
    static {
        propsList.add(new Prop("大屏幕", 5.0, 8.0, 2.0));
        propsList.add(new Prop("椅子A", 2.5, 3.0, 0.0));
        propsList.add(new Prop("主音响", -4.0, 1.0, 5.5));
    }

    // 2. 读取接口：依然用来返回当前的舞台所有道具状态
    @GetMapping("/api/stage")
    public List<Prop> getStageProps() {
        return propsList;
    }

    // 3. 接收并更新接口：前端把拖拽后的新坐标打包发给这里
    @PostMapping("/api/stage/update")
    public String updatePropLocation(@RequestBody Prop updatedProp) {
        // @RequestBody 会非常智能地把前端传来的 JSON 文本，自动组装成一个临时的 Prop 对象

        // 在我们的全局列表里寻找名字相同的道具，并更新它的坐标 (标准的 CSA 遍历寻找逻辑)
        for (Prop p : propsList) {
            if (p.getName().equals(updatedProp.getName())) {
                p.setX(updatedProp.getX());
                p.setY(updatedProp.getY());
                p.setZ(updatedProp.getZ());

                System.out.println("【云平台日志】" + p.getName() + " 的坐标已被成功更新为: (" + p.getX() + ", " + p.getY() + ", " + p.getZ() + ")");
                return "更新成功！";
            }
        }

        return "找不到名为 [" + updatedProp.getName() + "] 的道具";
    }

    @PostMapping("/api/stage/path")
    public ArrayList<Node> calculatePath(@RequestBody PathRequest request) {
        int[][] map = new int[30][30]; // 默认全是 0 (空地)

        // 👇 新增：遍历前端发来的障碍物，把它们在地图上“涂黑”设为 1
        if (request.getObstacles() != null) {
            for (int[] obs : request.getObstacles()) {
                int obsX = obs[0];
                int obsY = obs[1];
                // 加一层安全防护，防止坐标越界导致程序崩溃
                if (obsX >= 0 && obsX < 30 && obsY >= 0 && obsY < 30) {
                    map[obsX][obsY] = 1; // 1 代表墙壁/障碍物！
                }
            }
        }

        AStarPathfinder pathfinder = new AStarPathfinder();
        // 3. 开始计算路径！
        ArrayList<Node> path = pathfinder.findPath(
                map,
                request.getStartX(),
                request.getStartY(),
                request.getEndX(),
                request.getEndY()
        );

        // 4. Spring Boot 会自动把这个 ArrayList 转换成 JSON 数组发给前端
        return pathfinder.findPath(map, request.getStartX(), request.getStartY(), request.getEndX(), request.getEndY());
    }
}